const { crc32, inflateRawSync } = require('node:zlib');

const MAX = 4 * 1024 * 1024;
function zipError(ok) {
  if (!ok) throw new Error('ZIP 损坏、过大或压缩格式不受支持');
}
function readZip(bytes) {
  zipError(bytes.length >= 22 && bytes.length <= MAX);
  let end = bytes.length - 22;
  for (; end >= Math.max(0, bytes.length - 65557); end--) {
    if (bytes.readUInt32LE(end) === 0x06054b50 && end + 22 + bytes.readUInt16LE(end + 20) === bytes.length) break;
  }
  zipError(end >= 0 && bytes.readUInt32LE(end) === 0x06054b50);
  const count = bytes.readUInt16LE(end + 10);
  let pos = bytes.readUInt32LE(end + 16);
  zipError(count <= 1024 && pos + bytes.readUInt32LE(end + 12) === end &&
    bytes.readUInt32LE(end + 4) === 0 && count === bytes.readUInt16LE(end + 8));
  const result = new Map();
  let total = 0;
  for (let i = 0; i < count; i++) {
    zipError(pos + 46 <= end && bytes.readUInt32LE(pos) === 0x02014b50);
    const flags = bytes.readUInt16LE(pos + 8);
    const method = bytes.readUInt16LE(pos + 10);
    const checksum = bytes.readUInt32LE(pos + 16);
    const packed = bytes.readUInt32LE(pos + 20);
    const unpacked = bytes.readUInt32LE(pos + 24);
    const nameSize = bytes.readUInt16LE(pos + 28);
    const offset = bytes.readUInt32LE(pos + 42);
    zipError(!(flags & 1) && pos + 46 + nameSize <= end && offset + 30 <= pos &&
      bytes.readUInt32LE(offset) === 0x04034b50);
    const name = bytes.toString('utf8', pos + 46, pos + 46 + nameSize);
    const start = offset + 30 + bytes.readUInt16LE(offset + 26) + bytes.readUInt16LE(offset + 28);
    pos += 46 + nameSize + bytes.readUInt16LE(pos + 30) + bytes.readUInt16LE(pos + 32);
    zipError(start + packed <= end && pos <= end);
    if (!/^(?:levels\/[^/]+\.json|extensions\/[^/]+\.extension\.json|index\.json)$/.test(name)) continue;
    total += unpacked;
    zipError(total <= MAX && !result.has(name) && (method === 0 || method === 8));
    const data = bytes.subarray(start, start + packed);
    const content = method === 0 ? data : inflateRawSync(data, { maxOutputLength: Math.max(1, unpacked) });
    zipError(content.length === unpacked && crc32(content) === checksum);
    result.set(name, JSON.parse(content.toString('utf8')));
  }
  zipError(pos === end);
  return result;
}

function candidateEntries(bytes) {
  const files = readZip(bytes);
  const levels = [];
  const extensions = new Map();
  for (const [name, value] of files) {
    if (name.startsWith('levels/')) levels.push(value);
    if (name.startsWith('extensions/')) {
      if (extensions.has(value.levelId)) throw new Error('ZIP 中扩展关号重复');
      extensions.set(value.levelId, value);
    }
  }
  if (!levels.length) throw new Error('ZIP 缺少 levels/*.json');
  const result = levels.map(base => {
    if (!extensions.has(base.id)) return base;
    const extension = extensions.get(base.id);
    extensions.delete(base.id);
    return { format: 'canal-level-editor-v3', base, extension };
  });
  if (extensions.size) throw new Error('ZIP 中存在没有基础配置的扩展');
  return result;
}

function writeZip(entries) {
  const files = [];
  const directory = [];
  let offset = 0;
  for (const [name, json] of Object.entries(entries)) {
    const label = Buffer.from(name);
    const data = Buffer.from(JSON.stringify(json, null, 2) + '\n');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x800, 6);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(label.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x800, 8);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(label.length, 28);
    central.writeUInt32LE(offset, 42);
    files.push(local, label, data);
    directory.push(central, label);
    offset += local.length + label.length + data.length;
  }
  const end = Buffer.alloc(22);
  const count = Object.keys(entries).length;
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(count, 8);
  end.writeUInt16LE(count, 10);
  end.writeUInt32LE(directory.reduce((length, entry) => length + entry.length, 0), 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...files, ...directory, end]);
}

module.exports = { candidateEntries, writeZip, MAX };
