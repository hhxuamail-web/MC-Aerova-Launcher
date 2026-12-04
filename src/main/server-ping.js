const net = require('net');
const dns = require('dns/promises');

function encodeVarInt(value) {
  let current = Number(value) >>> 0;
  const bytes = [];
  do {
    let byte = current & 0x7f;
    current >>>= 7;
    if (current) byte |= 0x80;
    bytes.push(byte);
  } while (current);
  return Buffer.from(bytes);
}

function readVarInt(buffer, offset = 0) {
  let value = 0;
  let shift = 0;
  for (let index = offset; index < buffer.length && index < offset + 5; index += 1) {
    const byte = buffer[index];
    value |= (byte & 0x7f) << shift;
    if (!(byte & 0x80)) return { value, size: index - offset + 1 };
    shift += 7;
  }
  return null;
}

function packetIdAndString(packet) {
  const id = readVarInt(packet, 0);
  if (!id) throw new Error('服务器状态数据不完整');
  const length = readVarInt(packet, id.size);
  if (!length || id.size + length.size + length.value > packet.length) throw new Error('服务器状态数据不完整');
  const start = id.size + length.size;
  return JSON.parse(packet.subarray(start, start + length.value).toString('utf8'));
}

function componentText(value) {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(componentText).join('');
  if (!value || typeof value !== 'object') return '';
  return `${value.text || ''}${componentText(value.extra || [])}`;
}

function cleanMotd(value) {
  return componentText(value)
    .replace(/§[0-9A-FK-ORX]/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500);
}

function parseServerAddress(value, defaultPort = 25565) {
  const input = String(value || '').trim().replace(/^minecraft:\/\//i, '').replace(/\/+$/, '');
  let host;
  let port = defaultPort;
  let explicitPort = false;
  if (/^\[[0-9a-f:]+\](?::\d{1,5})?$/i.test(input)) {
    const end = input.indexOf(']');
    host = input.slice(1, end);
    if (input[end + 1] === ':') {
      port = Number(input.slice(end + 2));
      explicitPort = true;
    }
  } else {
    const match = /^([a-z0-9.-]+)(?::(\d{1,5}))?$/i.exec(input);
    if (!match) throw new Error('请输入有效的服务器地址，例如 play.example.com:25565');
    host = match[1];
    if (match[2]) {
      port = Number(match[2]);
      explicitPort = true;
    }
  }
  if (!host || host.length > 253) throw new Error('服务器地址过长或格式无效');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('服务器端口必须是 1 到 65535');
  return { host, port, explicitPort };
}

async function resolveEndpoint(address, timeout = 6000) {
  const parsed = parseServerAddress(address);
  if (parsed.explicitPort || net.isIP(parsed.host)) return parsed;
  try {
    const records = await dns.resolveSrv(`_minecraft._tcp.${parsed.host}`);
    if (records.length) {
      records.sort((a, b) => a.priority - b.priority || b.weight - a.weight);
      return { host: records[0].name, port: records[0].port, explicitPort: true };
    }
  } catch {}
  return parsed;
}

function handshakePacket(host, port) {
  const hostBytes = Buffer.from(host, 'utf8');
  const body = Buffer.concat([
    Buffer.from([0x00]),
    encodeVarInt(0),
    encodeVarInt(hostBytes.length),
    hostBytes,
    Buffer.from([(port >> 8) & 0xff, port & 0xff]),
    encodeVarInt(1)
  ]);
  return Buffer.concat([encodeVarInt(body.length), body]);
}

async function pingMinecraftServer(value, options = {}) {
  const endpoint = await resolveEndpoint(value, options.timeout);
  const timeout = Math.max(1500, Math.min(15000, Number(options.timeout) || 6000));
  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const socket = net.createConnection({ host: endpoint.host, port: endpoint.port });
    let buffer = Buffer.alloc(0);
    let settled = false;
    const finish = (error, result) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (error) reject(error);
      else resolve(result);
    };
    socket.setTimeout(timeout, () => finish(new Error('服务器响应超时')));
    socket.once('error', (error) => finish(new Error(`无法连接服务器：${error.message}`)));
    socket.once('close', () => {
      if (!settled) finish(new Error('服务器提前关闭了连接'));
    });
    socket.once('connect', () => {
      socket.write(Buffer.concat([
        handshakePacket(endpoint.host, endpoint.port),
        Buffer.from([0x01, 0x00])
      ]));
    });
    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      if (buffer.length > 2 * 1024 * 1024) return finish(new Error('服务器状态响应过大'));
      while (buffer.length) {
        const length = readVarInt(buffer, 0);
        if (!length) return;
        const packetEnd = length.size + length.value;
        if (buffer.length < packetEnd) return;
        const packet = buffer.subarray(length.size, packetEnd);
        buffer = buffer.subarray(packetEnd);
        try {
          const status = packetIdAndString(packet);
          finish(null, {
            ok: true,
            host: endpoint.host,
            port: endpoint.port,
            latency: Date.now() - startedAt,
            description: cleanMotd(status.description),
            version: String(status.version?.name || ''),
            protocol: Number(status.version?.protocol) || null,
            players: {
              online: Number(status.players?.online) || 0,
              max: Number(status.players?.max) || 0
            },
            favicon: typeof status.favicon === 'string' && status.favicon.length < 1024 * 1024
              ? status.favicon
              : null
          });
        } catch (error) {
          finish(error);
        }
        return;
      }
    });
  });
}

module.exports = { pingMinecraftServer, parseServerAddress, cleanMotd };
