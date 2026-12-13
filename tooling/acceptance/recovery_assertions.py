"""Independent response and event model for the frozen W02-P-06 fixture CLI.

Expected events come from accepted requests (not the queried history).
Read only public response fields and digest-addressed fixture artifacts.
This small model is not an implementation of the supervisor or a ledger.
"""
from copy import deepcopy
import json
import re


def check(ok, label):
    if not ok:
        raise AssertionError(label)


def same(left, right):
    # bool is an int subclass: equality alone admits e.g. seq=True for 1.
    return json.dumps(left, sort_keys=True) == json.dumps(right, sort_keys=True)


def match(obj, **fields):
    check(type(obj) is dict, "expected an object")
    for key, value in fields.items():
        check(key in obj and same(obj[key], value), "incorrect or missing " + key)


def shape(obj, names):
    check(type(obj) is dict and set(obj) == set(names.split()), "wrong fields: " + names)


def token(value, size=64):
    check(type(value) is str and re.fullmatch(f"[a-f0-9]{{{size}}}", value), "invalid identifier")
    return value


def number(value):
    check(type(value) is int and value >= 0, "invalid counter")
    return value


class Reservations:
    """Derive grants, expiry and availability from writes, not the claimed ready list."""

    def __init__(self):
        self.rows, self.used = {}, set()

    def grant(self, row, lease):
        token(lease, 32)
        check(lease not in self.used, "old fence reused")
        self.used.add(lease)
        row["lease"] = lease

    @staticmethod
    def release(row):
        row.update(lease=None, expires_ms=None, active_run=None)

    def apply(self, request, receipt, clock, mode):
        op, key = request["op"], request.get("task")
        if op == "plan":
            for job in request["tasks"]:
                self.rows[job["id"]] = dict(
                    job, state="READY", generation=0, attempt=0, blocked_reason=None,
                    lease=None, expires_ms=None, claimed_ms=None, heartbeat_ms=None,
                    progress_ms=None, checkpoint=None, last_checkpoint=None, target=None,
                    tested=None, evidence=None, retry_after_ms=None, active_run=None,
                )
        if op == "restore":
            for row in self.rows.values():
                if row["lease"] is not None:
                    # A fresh, inert token is only available from the following snapshot.
                    row.update(lease=..., expires_ms=clock)
        if key is None:
            return
        row = self.rows[key]
        if op == "claim":
            started = clock if clock is not None else number(receipt["expires_ms"]) - 60_000
            row.update(state="CLAIMED", generation=row["generation"] + 1, lease=...,
                       claimed_ms=started, heartbeat_ms=started, progress_ms=started,
                       expires_ms=started + 60_000)
            if receipt is not None:
                self.grant(row, receipt["lease"])
                self.match_claim(key, receipt)
        elif op == "heartbeat":
            expiry = min(row["claimed_ms"] + 300_000, clock + 60_000)
            match(receipt, expires_ms=expiry)
            row.update(heartbeat_ms=clock, expires_ms=expiry)
        elif op == "progress":
            row["progress_ms"] = clock
        elif op == "checkpoint":
            row.update(state="CHECKPOINTED", checkpoint=request["sha"], last_checkpoint=request["sha"],
                       target=receipt["target"], progress_ms=clock)
        elif op == "verify":
            row["attempt"] += 1
            if receipt is None:
                row.update(state="RUNNING", active_run=...)
            else:
                row.update(state=receipt["state"], retry_after_ms=receipt["retry_after_ms"],
                           evidence=receipt["evidence"], tested=request["sha"], progress_ms=clock)
                if receipt["state"] == "BLOCKED":
                    row["blocked_reason"] = receipt["outcome"]
                    self.release(row)
        elif op == "review":
            row.update(state=receipt["state"],
                       blocked_reason="REJECTED" if request["decision"] == "reject" else None)
            self.release(row)
        elif op == "confirm":
            if receipt is None:
                row.update(lease=..., active_run=..., expires_ms=clock + 60_000)
            else:
                row["progress_ms"] = clock
        elif op == "reconcile":
            match(row, lease=request["lease"])
            check(clock >= row["expires_ms"], "premature reconciliation accepted")
            self.release(row)
            if row["state"] == "DONE":
                if mode == "QUARANTINED":
                    row["blocked_reason"] = "CONFIRM_ATTEMPTS"
            else:
                row.update(state="READY", checkpoint=None, tested=None, evidence=None, target=None)

    def match_claim(self, key, receipt):
        row = self.rows[key]
        match(receipt, generation=row["generation"], expires_ms=row["expires_ms"], lease=row["lease"])

    @staticmethod
    def collides(left, right):
        def holder(row):
            return row["reviewer"] if row["state"] == "DONE" else row["owner"]
        if holder(left) == holder(right):
            return True
        return any(a == b or a.startswith(b + "/") or b.startswith(a + "/")
                   for a in left["paths"] for b in right["paths"])

    def snapshot(self, packet, body, clock, mode):
        now = number(body["now_ms"])
        if clock is not None:
            match(body, now_ms=packet.get("now_ms", clock))
        check(self.rows.keys() == body["tasks"].keys(), "unexpected task inventory")
        reserved = []
        for key, row in self.rows.items():
            visible = body["tasks"][key]
            if row["lease"] is ...:
                self.grant(row, visible.get("lease"))
            if row["active_run"] is ...:
                row["active_run"] = token(visible.get("active_run"), 32)
            expired = row["lease"] is not None and now >= row["expires_ms"]
            match(visible, **row, expired=expired)
            if row["lease"] is not None:
                check(row["claimed_ms"] <= now, "claim in future")
                # Expiry alone does not free paths or the executing actor.
                check(not any(self.collides(row, active) for active in reserved), "dual reservation")
                reserved.append(row)
        ready = []
        if mode == "ACTIVE" and now <= 2**53 - 1 - 60_000:
            ready = [key for key, row in sorted(self.rows.items())
                     if row["state"] == "READY"
                     and all(self.rows[dep]["state"] == "DONE" for dep in row["deps"])
                     and not any(self.collides(row, other) for other in reserved)]
        match(body, ready=ready)


class Oracle:
    """Per-case expectations. No writes or access to supervisor internals."""

    def __init__(self, artifact, parse):
        self.artifact, self.parse = artifact, parse
        self.requests, self.expected, self.prefix, self.heads = {}, [], [], {}
        self.reservations = Reservations()
        self.decisions, self.verified, self.confirmed, self.interruptions = {}, {}, {}, {}
        self.runs, self.inflight, self.confirm_attempts = set(), {}, {}
        self.view, self.epoch, self.clock, self.policy = {}, None, 0, None
        self.mode, self.pending = "ACTIVE", []

    def proof(self, identifier):
        return self.parse(self.artifact(token(identifier)).read_bytes())

    def observe(self, packet, body, fault=None):
        op, key = packet["op"], packet.get("task")
        if op == "status":
            return self.status(packet, body)
        if op == "history":
            return self.history(body)
        if op in ("init", "restore"):
            epoch = token(body.get("epoch"), 32)
            check(epoch != self.epoch, "epoch not rotated")
            self.epoch = epoch
            if op == "init":
                shape(body, "ok epoch")
                if packet["clock"] == "system":
                    self.clock = None
            else:
                self.pending = sorted(k for k, d in self.decisions.items() if d["decision"] == "approve")
                self.mode = "HOLD"
                check(self.pending and packet["expected_head"] == self.prefix[-1]["digest"], "unsealed")
                self.transfer(body, "epoch pending_confirmations")
                match(body, pending_confirmations=self.pending)
        else:
            match(packet, epoch=self.epoch)
            if fault == "before-commit":
                return
            identity = (self.epoch, packet["request"])
            if identity in self.requests:
                original, result = self.requests[identity]
                check(same(packet, original), "request collision acknowledged")
                if result is not None:
                    check(same(body, result), "replay differs from committed response")
                    return
                # Only an after-commit crash may leave a committed claim without a receipt.
                check(op == "claim" and body is not None, "replayed incomplete operation")
                self.claim(body)
                self.reservations.match_claim(key, body)
                self.requests[identity] = deepcopy((packet, body))
                return
            self.requests[identity] = deepcopy((packet, body))
        if self.clock is not None:
            now = packet.get("now_ms", self.clock)
            check(number(now) >= self.clock, "regressed write time")
            self.clock = now
        if op in ("verify", "confirm"):
            self.append(packet, op + ":start")
            if op == "confirm":
                self.confirm_attempts[key] = self.confirm_attempts.get(key, 0) + 1
                self.prior_approval(packet)
            if body is None:
                self.inflight[key] = op
                self.reservations.apply(packet, body, self.clock, self.mode)
                return
            self.test(packet, body)
        elif op == "review":
            self.decision(packet, body)
        elif op == "reconcile":
            self.reconcile(packet, body)
        elif op == "claim" and body is not None:
            self.claim(body)
        elif op == "checkpoint":
            shape(body, "ok state sha target tree")
            match(body, state="CHECKPOINTED", sha=packet["sha"])
            target = self.proof(body["target"])
            match(target, sha=packet["sha"], tree=token(body["tree"], 40))
        elif op == "plan":
            shape(body, "ok planned")
            match(body, planned=[job["id"] for job in packet["tasks"]])
        elif op == "progress":
            shape(body, "ok progress_ms")
            match(body, progress_ms=self.clock)
        elif op == "heartbeat":
            shape(body, "ok heartbeat_ms expires_ms")
            match(body, heartbeat_ms=self.clock)
        elif op == "seal":
            self.mode = "SEALED"
            self.transfer(body, "head")
            self.heads[len(self.expected)+1] = token(body["head"])
        self.reservations.apply(packet, body, self.clock, self.mode)
        self.append(packet, op)

    def transfer(self, body, fields):
        shape(body, "ok mode " + fields)
        match(body, mode=self.mode)

    @staticmethod
    def claim(body):
        shape(body, "ok lease generation expires_ms")
        token(body["lease"], 32)
        check(number(body["generation"]) and number(body["expires_ms"]), "empty grant")

    def append(self, packet, operation):
        self.expected.append(dict(op=operation, task=packet.get("task"), epoch=self.epoch,
                                  actor=packet.get("actor", "prime"), seq=len(self.expected)+1))
        if self.clock is not None:
            self.expected[-1]["at_ms"] = self.clock

    def history(self, body):
        shape(body, "ok events")
        entries = body["events"]
        check(type(entries) is list and len(entries) == len(self.expected) > 0, "wrong event count")
        check(same(entries[:len(self.prefix)], self.prefix), "history prefix changed")
        seen = set()
        for seq, (event, fields) in enumerate(zip(entries, self.expected), 1):
            shape(event, "actor at_ms digest epoch op seq task")
            match(event, **fields)
            number(event["at_ms"])
            marker = token(event["digest"])
            check(marker not in seen and marker == self.heads.get(seq, marker), "bad history watermark")
            seen.add(marker)
        self.prefix = deepcopy(entries)

    def status(self, packet, body):
        count = number(body.get("events"))
        shape(body, "ok command epoch events head mode now_ms pending_confirmations policy ready schema tasks")
        match(body, command="fixture-v1", schema=1)
        check(count == len(self.expected), "unexpected events at snapshot")
        marker = token(body.get("head"))
        check(self.heads.setdefault(count, marker) == marker, "changed snapshot at same sequence")
        policy = token(body.get("policy"))
        self.policy = self.policy or policy
        match(body, epoch=self.epoch, policy=self.policy, mode=self.mode, pending_confirmations=self.pending)
        self.reservations.snapshot(packet, body, self.clock, self.mode)
        for key, row in body["tasks"].items():
            if key in self.decisions:
                match(row, **self.decisions[key])
            else:
                check(row.get("state") != "DONE" and row.get("decision") is None, "unreviewed decision")
            match(row, confirmation=self.confirmed.get(key), confirm_interruption=self.interruptions.get(key),
                  confirm_attempt=self.confirm_attempts.get(key, 0))
            if key in self.inflight:
                token(row.get("active_run"), 32)
                token(row.get("lease"), 32)
                if self.view and self.view["tasks"][key].get("active_run"):
                    old = self.view["tasks"][key]
                    match(row, active_run=old["active_run"], lease=old["lease"], expires_ms=old["expires_ms"])
            elif key in self.decisions:
                match(row, lease=None, active_run=None, expires_ms=None)
        self.view = deepcopy(body)

    def test(self, packet, result):
        key, phase = packet["task"], packet["op"]
        row = self.view["tasks"][key]
        confirm = phase == "confirm"
        if confirm:
            self.pending.remove(key)
            self.mode = "HOLD" if self.pending else "ACTIVE"
            self.transfer(result, "evidence outcome")
            match(result, outcome="PASS")
            check(result["evidence"] != row["evidence"], "confirmation reused the verify proof")
            self.confirmed[key] = result["evidence"]
        else:
            shape(result, "ok evidence outcome attempt state retry_after_ms")
            match(packet, actor=row["owner"], lease=row["lease"])
            outcome = result["outcome"]
            retry = outcome == "TIMEOUT" and row["attempt"] < 2
            next_state = "REVIEW" if outcome == "PASS" else "RETRY" if retry else "BLOCKED"
            match(result, state=next_state, attempt=number(row["attempt"]) + 1)
            self.verified[key] = result["evidence"]
        proof = self.proof(result["evidence"])
        target = self.proof(row["target"])
        match(target, sha=packet["sha"], file=row["paths"][0], base=row["base"])
        match(row, checkpoint=packet["sha"])
        match(proof, phase=phase, outcome=result["outcome"], sha=packet["sha"], epoch=self.epoch,
              task=key, command="fixture-v1", acceptance_version="acceptance-v1", policy=self.policy,
              generation=row["generation"], attempt=row["attempt"] if confirm else result["attempt"],
              confirm_attempt=self.confirm_attempts.get(key, 0), target=row["target"], tree=target["tree"],
              input_digest=target["input_digest"], owner=row["owner"], reviewer=row["reviewer"])
        run = token(proof.get("run"), 32)
        check(run not in self.runs, "run ID reused")
        self.runs.add(run)
        exit_code = {"PASS": 0, "FAIL": 1, "TIMEOUT": None}[result["outcome"]]
        timed_out = result["outcome"] == "TIMEOUT"
        match(proof, exit=exit_code, fault="timeout" if timed_out else None,
              limit_ms=750 if timed_out else 30000)
        if timed_out:
            check(number(proof["elapsed_ns"]) >= 750_000_000, "timeout without elapsed limit")

    def decision(self, packet, result):
        key = packet["task"]
        row = self.view["tasks"][key]
        proof = packet["evidence"]
        check(key not in self.decisions and self.verified.get(key) == proof, "duplicate or old decision")
        match(row, state="REVIEW", decision=None, tested=packet["sha"], checkpoint=packet["sha"],
              lease=packet["lease"], reviewer=packet["actor"], evidence=proof)
        check(row["owner"] != packet["actor"] and packet.get("ack") == row["first_failure"],
              "not an independent acknowledged review")
        match(self.proof(proof), task=key, epoch=self.epoch, sha=packet["sha"], phase="verify",
              reviewer=packet["actor"], outcome="PASS", generation=row["generation"], attempt=row["attempt"])
        state = {"approve": "DONE", "reject": "BLOCKED"}[packet["decision"]]
        shape(result, "ok evidence sha state")
        match(result, state=state, sha=packet["sha"], evidence=proof)
        self.decisions[key] = dict(state=state, decision=packet["decision"], evidence=proof,
                                   tested=packet["sha"], checkpoint=packet["sha"], target=row["target"],
                                   generation=row["generation"], attempt=row["attempt"],
                                   reviewer=packet["actor"], first_failure=row["first_failure"])

    def prior_approval(self, packet):
        key = packet["task"]
        check(self.mode == "HOLD" and key in self.pending, "unexpected confirmation")
        match(self.decisions[key], state="DONE", decision="approve", reviewer=packet["actor"],
              tested=packet["sha"], evidence=packet["evidence"])
        original = self.proof(packet["evidence"])
        check(original["epoch"] != self.epoch, "confirmation not in a new epoch")

    def reconcile(self, packet, result):
        key = packet["task"]
        row = self.view["tasks"][key]
        match(packet, actor="prime", lease=row["lease"], observed="isolated")
        phase = self.inflight.pop(key, None)
        if phase != "confirm":
            shape(result, "ok generation state")
            match(result, state="READY", generation=row["generation"])
            return
        attempt = self.confirm_attempts[key]
        self.mode = "QUARANTINED" if attempt == 3 else "HOLD"
        self.transfer(result, "interruption")
        proof = self.proof(result["interruption"])
        run = token(row["active_run"], 32)
        check(run not in self.runs, "disappeared confirmation reused run")
        self.runs.add(run)
        shape(proof, "at_ms attempt epoch observed outcome run sha task")
        match(proof, at_ms=packet["now_ms"], attempt=attempt, epoch=self.epoch, observed="isolated",
              outcome="CONFIRM_INTERRUPTED", run=run, sha=row["tested"], task=key)
        self.interruptions.setdefault(key, result["interruption"])

    def close(self, trial):
        # Some original cases end with a status read after the last history.
        # Demand the entire suffix on the public path, including confirm B.
        if len(self.prefix) != len(self.expected):
            trial.history()
        check(not self.inflight, "unresolved run at case exit")
        for key in self.decisions:
            check(sum(e["op"] == "review" and e["task"] == key for e in self.prefix) == 1,
                  "expected a single independent decision")
