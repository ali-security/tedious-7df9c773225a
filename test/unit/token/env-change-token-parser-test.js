const StreamParser = require('../../../src/token/stream-parser');
const WritableTrackingBuffer = require('../../../src/tracking-buffer/writable-tracking-buffer');
const { PacketSizeEnvChangeToken } = require('../../../src/token/token');
const assert = require('chai').assert;

describe('Env Change Token Parser', () => {
  it('should write to database', async () => {
    const oldDb = 'old';
    const newDb = 'new';

    const buffer = new WritableTrackingBuffer(50, 'ucs2');

    buffer.writeUInt8(0xe3);
    buffer.writeUInt16LE(0); // Length written later
    buffer.writeUInt8(0x01); // Database
    buffer.writeBVarchar(newDb);
    buffer.writeBVarchar(oldDb);

    const data = buffer.data;
    data.writeUInt16LE(data.length - 3, 1);

    const parser = StreamParser.parseTokens([data], {}, {});
    const result = await parser.next();
    assert.isFalse(result.done);
    const token = result.value;
    assert.strictEqual(token.type, 'DATABASE');
    assert.strictEqual(token.oldValue, 'old');
    assert.strictEqual(token.newValue, 'new');
  });

  it('should write with correct packet size', async () => {
    const oldSize = '1024';
    const newSize = '2048';

    const buffer = new WritableTrackingBuffer(50, 'ucs2');

    buffer.writeUInt8(0xe3);
    buffer.writeUInt16LE(0); // Length written later
    buffer.writeUInt8(0x04); // Packet size
    buffer.writeBVarchar(newSize);
    buffer.writeBVarchar(oldSize);

    const data = buffer.data;
    data.writeUInt16LE(data.length - 3, 1);

    const parser = StreamParser.parseTokens([data], {}, {});
    const result = await parser.next();
    assert.isFalse(result.done);
    const token = result.value;

    assert.strictEqual(token.type, 'PACKET_SIZE');
    assert.strictEqual(token.oldValue, 1024);
    assert.strictEqual(token.newValue, 2048);
  });

  function buildPacketSizeChange(newSize, oldSize = '4096') {
    const buffer = new WritableTrackingBuffer(50, 'ucs2');

    buffer.writeUInt8(0xe3);
    buffer.writeUInt16LE(0); // Length written later
    buffer.writeUInt8(0x04); // Packet size
    buffer.writeBVarchar(newSize, 'ucs2');
    buffer.writeBVarchar(oldSize, 'ucs2');

    const data = buffer.data;
    data.writeUInt16LE(data.length - 3, 1);
    return data;
  }

  for (const newSize of ['512', '32767']) {
    it(`accepts a packet size change to ${newSize}`, async function() {
      const parser = StreamParser.parseTokens([buildPacketSizeChange(newSize)], {}, {});
      const result = await parser.next();
      assert.isFalse(result.done);

      const token = result.value;
      assert.instanceOf(token, PacketSizeEnvChangeToken);
      assert.strictEqual(token.newValue, Number(newSize));
    });
  }

  for (const newSize of ['8', '0', '-1', '511', '32768', '', 'abc', '4096abc', '1024.5']) {
    it(`rejects a packet size change to ${JSON.stringify(newSize)}`, async function() {
      const parser = StreamParser.parseTokens([buildPacketSizeChange(newSize)], {}, {});

      let error;
      try {
        await parser.next();
      } catch (err) {
        error = err;
      }

      assert.instanceOf(error, Error);
      assert.match(error.message, /Server sent an invalid packet size/);
    });
  }

  it('should be of bad type', async () => {
    const buffer = new WritableTrackingBuffer(50, 'ucs2');

    buffer.writeUInt8(0xe3);
    buffer.writeUInt16LE(0); // Length written later
    buffer.writeUInt8(0xff); // Bad type

    const data = buffer.data;
    data.writeUInt16LE(data.length - 3, 1);

    const parser = StreamParser.parseTokens([data], {}, {});
    const result = await parser.next();

    assert.isTrue(result.done);
    assert.isUndefined(result.value);
  });
});
