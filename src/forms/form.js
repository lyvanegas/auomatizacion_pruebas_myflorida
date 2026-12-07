function normalizePhoneNumber(phone) {
  return String(phone || '').replace(/\D/g, '');
}

function validateBasicInfo({ companyName, companyPhone, acceptTerms }) {
  const normalizedName = String(companyName || '').trim();
  const digitsOnlyPhone = normalizePhoneNumber(companyPhone);

  if (!normalizedName) {
    return { isValid: false, reason: 'companyName is required' };
  }
  if (!digitsOnlyPhone || digitsOnlyPhone.length < 7) {
    return { isValid: false, reason: 'companyPhone must be a valid phone number' };
  }
  if (!acceptTerms) {
    return { isValid: false, reason: 'acceptTerms must be true' };
  }

  return { isValid: true, companyName: normalizedName, companyPhone: digitsOnlyPhone };
}

function validateOwnerInfo({ ownerName, ownerPhone, ownerPercentage = '100' }) {
  const normalizedOwner = String(ownerName || '').trim();
  const digitsOnlyPhone = normalizePhoneNumber(ownerPhone);
  const percentageNum = Number(ownerPercentage);

  if (!normalizedOwner) {
    return { isValid: false, reason: 'ownerName is required' };
  }
  if (!digitsOnlyPhone || digitsOnlyPhone.length < 7) {
    return { isValid: false, reason: 'ownerPhone must be a valid phone number' };
  }
  if (isNaN(percentageNum) || percentageNum <= 0 || percentageNum > 100) {
    return { isValid: false, reason: 'ownerPercentage must be between 1 and 100' };
  }

  return { isValid: true, ownerName: normalizedOwner, ownerPhone: digitsOnlyPhone, ownerPercentage: percentageNum };
}

module.exports = {
  normalizePhoneNumber,
  validateBasicInfo,
  validateOwnerInfo,
};
