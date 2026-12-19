export interface OwnerVerificationProfileSummary {
  id?: string;
  accountRole: 'owner' | 'operator';
  ownerFullName: string;
  businessName: string;
  panNumberMasked?: string;
  panMasked?: string;
  panNumber?: string;
  panCardName: string;
  panVerifiedName?: string;
  panVerified?: boolean;
  panProviderRef?: string;
  panFailureReason?: string;
  registeredMobile: string;
  maskedMobile?: string;
  registeredEmail: string;
  maskedEmail?: string;
  mobileVerified: boolean;
  emailVerified: boolean;
  panDocUploaded?: boolean;
  panDocFileName?: string;
  hasPrivatePanDocument?: boolean;
  profileStatus?: string;
  recoveryCodesGeneratedAt?: string;
  recoveryCodesRemaining?: number;
  activeRecoveryCodeCount?: number;
  updatedAt?: string;
}

export interface RecoveryAuditLogEntry {
  id: string;
  action: string;
  event_type?: string;
  actor: string;
  operator_user_id?: string;
  severity?: 'info' | 'warning' | 'critical' | 'success' | string;
  ipAddress?: string;
  status: 'success' | 'failed' | 'info' | string;
  detail?: string;
  createdAt: string;
  created_at: string;
}

export interface SmartRecoveryConfigStatus {
  msg91Configured: boolean;
  msg91WhatsappIntegrated?: boolean;
  emailOtpConfigured: boolean;
  emailProvider?: string;
  encryptionConfigured: boolean;
  kycBucketConfigured?: boolean;
  adminSignedAuthReady?: boolean;
  panApiConfigured?: boolean;
  panProvider?: string;
}
