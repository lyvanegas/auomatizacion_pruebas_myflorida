const fs = require('fs');
const path = require('path');

const STORAGE_STATE_PATH = process.env.STORAGE_STATE_PATH || path.join(__dirname, '../../playwright/.auth/storage-state.json');

async function saveStorageState(context, filePath = STORAGE_STATE_PATH) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  await context.storageState({ path: filePath });
  return filePath;
}

function hasValidStorageState(filePath = STORAGE_STATE_PATH) {
  return fs.existsSync(filePath);
}

module.exports = {
  STORAGE_STATE_PATH,
  saveStorageState,
  hasValidStorageState,
};
