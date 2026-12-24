const { assert } = require('chai');

const BulkLoad = require('../../src/bulk-load');
const { typeByName: TYPES } = require('../../src/data-type');

describe('BulkLoad', function() {
  it('starts out as not being canceled', function() {
    const request = new BulkLoad('tablename', undefined, { tdsVersion: '7_2' }, { });
    assert.strictEqual(request.canceled, false);
  });

  describe('#cancel', function() {
    it('marks the request as canceled', function() {
      const request = new BulkLoad('tablename', undefined, { tdsVersion: '7_2' }, { });
      request.cancel();
      assert.strictEqual(request.canceled, true);
    });

    it('emits a `cancel` event', function() {
      const request = new BulkLoad('tablename', undefined, { tdsVersion: '7_2' }, { });

      let eventEmitted = false;
      request.on('cancel', () => { eventEmitted = true; });
      request.cancel();

      assert.strictEqual(eventEmitted, true);
    });

    it('only emits the `cancel` event on the first call', function() {
      const request = new BulkLoad('tablename', undefined, { tdsVersion: '7_2' }, { });
      request.cancel();

      let eventEmitted = false;
      request.on('cancel', () => { eventEmitted = true; });
      request.cancel();

      assert.strictEqual(eventEmitted, false);
    });
  });

  describe('generated SQL', function() {
    function buildBulkLoad(table) {
      const bulkLoad = new BulkLoad(table, undefined, { tdsVersion: '7_2' }, {}, () => {});
      bulkLoad.addColumn('id', TYPES.Int, { nullable: false });
      bulkLoad.addColumn('a]b', TYPES.Int, { nullable: true });
      bulkLoad.addColumn('x], [y', TYPES.Int, { nullable: true });
      return bulkLoad;
    }

    it('quotes column names and escapes `]` in them in the bulk insert statement', function() {
      assert.strictEqual(
        buildBulkLoad('dbo.MyTable').getBulkInsertSql(),
        'insert bulk dbo.MyTable([id] int, [a]]b] int, [x]], [y] int)'
      );
    });

    it('quotes column names and escapes `]` in them in the table creation statement', function() {
      assert.strictEqual(
        buildBulkLoad('#tmp').getTableCreationSql(),
        'CREATE TABLE #tmp(\n[id] int NOT NULL,\n[a]]b] int NULL,\n[x]], [y] int NULL\n)'
      );
    });

    it('uses the table name as-is', function() {
      assert.strictEqual(
        buildBulkLoad('[my schema].[my]]table]').getBulkInsertSql(),
        'insert bulk [my schema].[my]]table]([id] int, [a]]b] int, [x]], [y] int)'
      );
    });
  });
});
