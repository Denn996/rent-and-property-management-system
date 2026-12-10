export function getEffectiveRole(user) {
  if (!user) return '';
  if (user.is_superuser || user.is_staff) return 'ADMIN';
  return (user.effective_role || user.role || '').toUpperCase();
}

export function isManagementUser(user) {
  if (!user) return false;
  if (user.is_management || user.is_superuser || user.is_staff) return true;
  return ['ADMIN', 'LANDLORD', 'MANAGER'].includes(getEffectiveRole(user));
}

export function getRoleLabel(user) {
  const role = getEffectiveRole(user);
  if (role === 'ADMIN') return 'Admin';
  if (role === 'LANDLORD') return 'Landlord';
  if (role === 'MANAGER') return 'Property Manager';
  return 'Tenant';
}
