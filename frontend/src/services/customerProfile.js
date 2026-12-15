export const customerProfilePath = '/auth/customer-profile';

/** Chỉ chép những trường cần điền vào phần hành khách. */
export function travelerIdentity(profile) {
  return {
    date_of_birth: profile?.date_of_birth ?? '',
    gender: profile?.gender ?? '',
    document_type: profile?.document_type ?? '',
    document_number: profile?.document_number ?? ''
  };
}

/** Số giấy tờ cũ không còn phù hợp khi khách đổi hoặc bỏ loại giấy tờ. */
export function updateTravelerField(passenger, field, value) {
  const changes = field === 'document_type' && (!value || (passenger.document_type && passenger.document_type !== value))
    ? { document_number: '' }
    : {};
  return { ...passenger, ...changes, [field]: value };
}

/** Chỉ điền hồ sơ vào hành khách đầu tiên khi phần này chưa được chỉnh sửa. */
export function bookingTravelers(drafts, profile, fullName) {
  return drafts.map(passenger => passenger.useProfile
    ? { ...passenger, full_name: fullName, ...travelerIdentity(profile) }
    : passenger);
}
