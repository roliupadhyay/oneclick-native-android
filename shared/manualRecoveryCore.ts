export type RecoveryRequestStatus =
  | 'Pending'
  | 'Under Review'
  | 'Verified'
  | 'Rejected';

export interface RecoveryRequestRecord {
  id: string;
  request_code?: string;
  requestCode?: string;
  requestType: 'forgot_id' | 'forgot_password' | 'both' | string;
  fullName: string;
  operator_name?: string;
  companyName?: string;
  business_name?: string;
  mobile: string;
  registered_mobile?: string;
  email: string;
  registered_email?: string;
  userIdHint?: string;
  operator_id_submitted?: string;
  recovery_reason?: string;
  notes?: string;
  status: RecoveryRequestStatus;
  matchedOperatorId?: string;
  matched_operator_id?: string;
  recovery_action_completed?: string | boolean;
  adminNotes?: string;
  admin_notes?: string;
  createdAt: string;
  created_at: string;
  updatedAt?: string;
}

export interface SafeOperatorSummary {
  id: string;
  username?: string;
  userId: string;
  fullName?: string;
  role?: string;
  mobile?: string;
  maskedMobile?: string;
  email?: string;
  status?: string;
  isActive?: boolean;
}
