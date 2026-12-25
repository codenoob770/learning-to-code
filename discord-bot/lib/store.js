// Keeps everything the bot must remember in one file (data.json).
const fs = require('node:fs');

function createStore(file) {
  const data = { guilds: {}, usage: {}, ...(fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}) };

  function save() {
    const text = JSON.stringify(data, null, 2);
    try {
      // Write a copy first, so a crash can't leave a half-written file.
      fs.writeFileSync(`${file}.tmp`, text);
      fs.renameSync(`${file}.tmp`, file);
    } catch {
      fs.writeFileSync(file, text); // Windows sometimes blocks the rename for a moment
    }
  }

  function guild(id) {
    return (data.guilds[id] ??= { users: {}, warnings: {}, created: { channels: [], roles: [], rules: [] }, colorRoles: [], pingRoles: [], levelRoles: {} });
  }

  return { data, save, guild };
}

module.exports = { createStore };
