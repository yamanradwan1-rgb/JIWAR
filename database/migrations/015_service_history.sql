-- Staff detail is not a second event reader. The single, locked 012 queue
-- projection is the authorization predicate and the high-water mark. Limit
-- event fields to a position, class, action, instant, state and department.
CREATE FUNCTION jiwar.department_task_detail(wanted uuid)
RETURNS TABLE(
  reference uuid,created_at_ms bigint,quantity bigint,note text,title_en text,title_ar text,room_label text,
  stay_active boolean,starts_at_ms bigint,ends_at_ms bigint,version bigint,state text,
  assigned_to uuid,assignment_revision bigint,first_accepted_at_ms bigint,assignee_until_ms bigint,
  last_at_ms bigint,steps jsonb
) LANGUAGE sql STRICT SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT t.*,
    CASE WHEN t.stay_active
      AND floor(extract(epoch FROM clock_timestamp())*1000) >= t.starts_at_ms
      AND floor(extract(epoch FROM clock_timestamp())*1000) < t.ends_at_ms
      AND (t.state <> 'in_progress' OR floor(extract(epoch FROM clock_timestamp())*1000) < t.assignee_until_ms)
      -- The small visible suffix is checked by the server. For unusually
      -- long histories also ensure its hidden prefix has no missing version.
      AND (t.version<=65 OR t.version-65=(
        SELECT count(*) FROM jiwar.service_task_events prior
        WHERE prior.org_id=q.org_id AND prior.property_id=q.property_id AND prior.reference=q.reference
          AND prior.department_id=q.department_id AND prior.version<=t.version-64
      ))
      THEN (
        SELECT jsonb_agg(jsonb_build_object(
          'version',v.version,'action',v.action,'actor',v.actor,'at',v.created_at_ms,
          'status',v.state,'department',v.department_id
        ) ORDER BY v.version)
        FROM (
          SELECT h.version,'submitted'::text AS action,h.actor_kind AS actor,h.created_at_ms,h.state,h.department_id
          FROM jiwar.service_history h
          WHERE t.version<=64 AND h.org_id=q.org_id AND h.property_id=q.property_id AND h.reference=q.reference
            AND h.stay_id=q.stay_id AND h.subject_id=q.subject_id AND h.version=1
            AND h.department_id=q.department_id AND h.created_at_ms=q.created_at_ms
          UNION ALL
          SELECT e.version,e.command,'staff',e.created_at_ms,e.state,e.department_id
          FROM jiwar.service_task_events e
          WHERE e.org_id=q.org_id AND e.property_id=q.property_id AND e.reference=q.reference
            AND e.department_id=q.department_id AND e.version>t.version-64 AND e.version<=t.version
        ) v
      )
    END
  FROM jiwar.department_tasks(wanted,NULL,NULL,NULL,1) t
  JOIN jiwar.service_requests q ON q.reference=t.reference
    AND jiwar.service_duty_scope(q.org_id,q.property_id,q.department_id)
  WHERE t.reference=wanted
$$;
REVOKE ALL ON FUNCTION jiwar.department_task_detail(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION jiwar.department_task_detail(uuid) TO jiwar_runtime;
