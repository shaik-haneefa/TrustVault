/**
 * Centralized Midnight Amethyst × Electric Orchid × Champagne Lime badge and visual style helpers.
 * Ensures accessible contrast (>= 4.5:1) and consistent status semantics across all screens.
 */

export const BRAND_TOKENS = {
  aubergine: '#24152F',
  deepPlum: '#352040',
  electricOrchid: '#A855F7',
  orchidCta: '#9333EA',
  orchidDark: '#7E22CE',
  orchidSoft: '#F5EFF7',
  champagneLime: '#D6F36A',
  warmIvory: '#F7F3EA',
  ivoryTinted: '#FBF8F3',
  softWhite: '#FFFFFF',
  slateText: '#45404D',
  mutedText: '#5E5466',
  border: '#E8E1EB',
};

export function getPermissionBadgeSx(permission) {
  switch (permission) {
    case 'OWNER':
      return {
        bgcolor: '#24152F',
        color: '#D6F36A',
        border: '1px solid #352040',
        fontWeight: 700,
      };
    case 'EDIT':
      return {
        bgcolor: '#F3E8FF',
        color: '#7E22CE',
        border: '1px solid #D8B4FE',
        fontWeight: 600,
      };
    case 'DOWNLOAD':
      return {
        bgcolor: '#ECFDF5',
        color: '#15803D',
        border: '1px solid #BBF7D0',
        fontWeight: 600,
      };
    case 'VIEW':
    default:
      return {
        bgcolor: '#F5EFF7',
        color: '#45404D',
        border: '1px solid #D8CEE0',
        fontWeight: 600,
      };
  }
}

export function getOutcomeBadgeSx(outcome) {
  if (outcome === 'SUCCESS') {
    return {
      bgcolor: '#ECFDF5',
      color: '#15803D',
      border: '1px solid #BBF7D0',
      fontWeight: 600,
    };
  }
  if (outcome === 'DENIED') {
    return {
      bgcolor: '#FEF2F2',
      color: '#B91C1C',
      border: '1px solid #FECACA',
      fontWeight: 600,
    };
  }
  return {
    bgcolor: '#FFFBEB',
    color: '#B45309',
    border: '1px solid #FDE68A',
    fontWeight: 600,
  };
}

export function getStatusBadgeSx(status) {
  switch (status) {
    case 'ACTIVE':
    case 'Active':
    case 'CURRENT':
    case 'Current':
    case 'VALID':
      return {
        bgcolor: '#ECFDF5',
        color: '#15803D',
        border: '1px solid #BBF7D0',
        fontWeight: 600,
      };
    case 'ADMIN':
      return {
        bgcolor: '#F3E8FF',
        color: '#7E22CE',
        border: '1px solid #D8B4FE',
        fontWeight: 600,
      };
    case 'INVALID':
    case 'INACTIVE':
    case 'Inactive':
      return {
        bgcolor: '#FEF2F2',
        color: '#B91C1C',
        border: '1px solid #FECACA',
        fontWeight: 600,
      };
    case 'REVOKED':
    case 'Revoked':
    default:
      return {
        bgcolor: '#F5EFF7',
        color: '#45404D',
        border: '1px solid #E8E1EB',
        fontWeight: 600,
      };
  }
}

export function getAuditActionBadgeSx(action) {
  if (action?.startsWith('UNAUTHORIZED') || action === 'LOGIN_FAILURE') {
    return {
      bgcolor: '#FEF2F2',
      color: '#B91C1C',
      border: '1px solid #FECACA',
      fontWeight: 600,
    };
  }
  if (action === 'DOCUMENT_UPDATE') {
    return {
      bgcolor: '#F3E8FF',
      color: '#7E22CE',
      border: '1px solid #D8B4FE',
      fontWeight: 600,
    };
  }
  if (action === 'ACCESS_REVOKED' || action === 'DOCUMENT_DELETE') {
    return {
      bgcolor: '#FFFBEB',
      color: '#B45309',
      border: '1px solid #FDE68A',
      fontWeight: 600,
    };
  }
  return {
    bgcolor: '#F5EFF7',
    color: '#24152F',
    border: '1px solid #E8E1EB',
    fontWeight: 600,
  };
}

export function getFileTypePalette(mimeType) {
  if (mimeType === 'application/pdf') {
    return { bg: '#FEF2F2', color: '#B91C1C' };
  }
  if (mimeType === 'image/png' || mimeType === 'image/jpeg') {
    return { bg: '#F3E8FF', color: '#7E22CE' };
  }
  if (mimeType === 'text/plain') {
    return { bg: '#F5EFF7', color: '#45404D' };
  }
  if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    return { bg: '#ECFDF5', color: '#15803D' };
  }
  return { bg: '#F5EFF7', color: '#24152F' };
}
