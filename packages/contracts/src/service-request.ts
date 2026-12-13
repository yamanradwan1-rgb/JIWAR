/** Wire format for one confirmed revision, not a source of authority. */
export type SubmitServiceRequestV1 = Readonly<{
  version: 1;
  operationKey: string;
  draftId: string;
  draftRevision: number;
  serviceId: string;
  reviewRevision: string;
  quantity: number;
  note?: string;
}>;

export type ServiceRequestStatusV1 = 'new' | 'accepted' | 'in_progress' | 'completed';

/** The original acknowledgement. Current status is a separate, authorized read. */
export type ServiceRequestReceiptV1 = Readonly<{
  reference: string;
  version: 1;
  status: 'new';
  quantity: number;
  unitPriceMinor: number;
  totalMinor: number;
  currency: string;
}>;

export type SubmissionResultV1 =
  | { kind: 'created' | 'replayed'; receipt: ServiceRequestReceiptV1 }
  | { kind: 'denied'; reason: 'invalid' | 'unavailable' | 'not_authorized' }
  | { kind: 'review_required' }
  | { kind: 'conflict' }
  | { kind: 'unknown' };
