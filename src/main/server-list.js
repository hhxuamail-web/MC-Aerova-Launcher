const fsp = require('fs/promises');
const path = require('path');
const zlib = require('zlib');

class NbtReader {
  constructor(buffer) {
    this.buffer = buffer;
    this.offset = 0;
  }

  require(bytes) {
    if (this.offset + bytes > this.buffer.length) throw new Error('servers.dat 数据不完整');
  }

  byte() {
    this.require(1);
    return this.buffer[this.offset++];
  }

  int16() {
    this.require(2);
    const value = this.buffer.readInt16BE(this.offset);
    this.offset += 2;
    return value;
  }

  int32() {
    this.require(4);
    const value = this.buffer.readInt32BE(this.offset);
    this.offset += 4;
    return value;
  }

  int64() {
    this.require(8);
    const value = this.buffer.readBigInt64BE(this.offset);
    this.offset += 8;
    return value;
  }

  float() {
    this.require(4);
    const value = this.buffer.readFloatBE(this.offset);
    this.offset += 4;
    return value;
  }

  double() {
    this.require(8);
    const value = this.buffer.readDoubleBE(this.offset);
    this.offset += 8;
    return value;
  }

  string() {
    const length = this.buffer.readUInt16BE(this.offset);
    this.offset += 2;
    this.require(length);
    const value = this.buffer.subarray(this.offset, this.offset + length).toString('utf8');
    this.offset += length;
    return value;
  }

  namedTag() {
    const type = this.byte();
    if (type === 0) return null;
    const name = this.string();
    return { name, type, value: this.payload(type) };
  }

  payload(type) {
    switch (type) {
      case 1: return this.byte();
      case 2: return this.int16();
      case 3: return this.int32();
      case 4: return this.int64();
      case 5: return this.float();
      case 6: return this.double();
      case 7: {
        const length = this.int32();
        this.require(length);
        const value = Buffer.from(this.buffer.subarray(this.offset, this.offset + length));
        this.offset += length;
        return value;
      }
      case 8: return this.string();
      case 9: {
        const itemType = this.byte();
        const length = this.int32();
        return Array.from({ length }, () => this.payload(itemType));
      }
      case 10: {
        const value = {};
        while (true) {
          const entry = this.namedTag();
          if (!entry) break;
          value[entry.name] = entry.value;
        }
        return value;
      }
      case 11: {
        const length = this.int32();
        return Array.from({ length }, () => this.int32());
      }
      case 12: {
        const length = this.int32();
        return Array.from({ length }, () => this.int64());
      }
      default:
        throw new Error(`不支持 NBT 标签类型 ${type}`);
    }
  }
}

function writeString(value) {
  const data = Buffer.from(String(value), 'utf8');
  const prefix = Buffer.alloc(2);
  prefix.writeUInt16BE(Math.min(data.length, 65535), 0);
  return Buffer.concat([prefix, data.subarray(0, 65535)]);
}

function writeNamedString(name, value) {
  return Buffer.concat([Buffer.from([8]), writeString(name), writeString(value)]);
}

function writeNamedByte(name, value) {
  return Buffer.concat([Buffer.from([1]), writeString(name), Buffer.from([Number(value) & 0xff])]);
}

function writeServerTag(server) {
  const fields = [
    writeNamedString('name', String(server.name || server.ip || 'Minecraft Server').slice(0, 80)),
    writeNamedString('ip', String(server.ip || '').slice(0, 255))
  ];
  if (server.icon) fields.push(writeNamedString('icon', server.icon));
  fields.push(writeNamedByte('acceptTextures', Number(server.acceptTextures) ? 1 : 0));
  fields.push(writeNamedByte('hidden', Number(server.hidden) ? 1 : 0));
  return Buffer.concat([...fields, Buffer.from([0])]);
}

function serializeServers(servers) {
  const count = Buffer.alloc(4);
  count.writeInt32BE(servers.length, 0);
  const list = Buffer.concat([
    Buffer.from([10]),
    count,
    ...servers.map(writeServerTag)
  ]);
  const root = Buffer.concat([
    Buffer.from([10, 0, 0]),
    Buffer.concat([Buffer.from([9]), writeString('servers'), list]),
    Buffer.from([0])
  ]);
  return zlib.gzipSync(root, { level: 9 });
}

function parseServers(buffer) {
  let raw = buffer;
  if (buffer[0] === 0x1f && buffer[1] === 0x8b) raw = zlib.gunzipSync(buffer);
  const root = new NbtReader(raw).namedTag();
  if (!root || root.type !== 10) throw new Error('servers.dat 根标签无效');
  const list = root.value?.servers;
  const values = Array.isArray(list) ? list : [];
  return values
    .filter((item) => item && typeof item === 'object')
    .map((item, index) => ({
      index,
      name: String(item.name || item.ip || 'Minecraft Server'),
      ip: String(item.ip || ''),
      icon: typeof item.icon === 'string' ? item.icon : '',
      acceptTextures: Boolean(item.acceptTextures),
      hidden: Boolean(item.hidden)
    }))
    .filter((item) => item.ip);
}

async function readServers(folder) {
  const file = path.join(folder, 'servers.dat');
  try {
    return parseServers(await fsp.readFile(file));
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

async function writeServers(folder, servers) {
  const file = path.join(folder, 'servers.dat');
  const temp = `${file}.${process.pid}.tmp`;
  await fsp.mkdir(folder, { recursive: true });
  await fsp.writeFile(temp, serializeServers(servers));
  await fsp.rename(temp, file);
}

module.exports = { parseServers, serializeServers, readServers, writeServers };
