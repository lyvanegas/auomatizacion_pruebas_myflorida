const { FormPage } = require('./FormPage');
const { SignaturePage } = require('./SignaturePage');
const { normalizePhoneNumber, validateBasicInfo, validateOwnerInfo } = require('./form');
const { calculateSignatureStrokePath, isSignatureDataUrl } = require('./signature');

module.exports = {
  FormPage,
  SignaturePage,
  normalizePhoneNumber,
  validateBasicInfo,
  validateOwnerInfo,
  calculateSignatureStrokePath,
  isSignatureDataUrl,
};

