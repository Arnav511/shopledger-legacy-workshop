'use strict';

var assert = require('node:assert/strict');
var test = require('node:test');

var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');
var reports = require('../lib/reports');
var tax = require('../lib/tax');

test('invoice figures match ledger pricing for HSN items with a coupon', function () {
  var item = {
    id: 1,
    sku: 'RICE-1',
    name: 'Rice',
    hsn: '1006',
    price: 1000,
    qty: 1
  };
  var ledger = pricing.computeTotals([item], 'WELCOME');
  var printedInvoice = invoice.computeInvoiceFigures({ coupon: 'WELCOME', items: [item] });

  assert.equal(tax.getRateForItem(item), 0.05);
  assert.deepEqual(
    { subtotal: printedInvoice.subtotal, discount: printedInvoice.discount, tax: printedInvoice.tax, total: printedInvoice.total },
    { subtotal: ledger.subtotal, discount: ledger.discount, tax: ledger.tax, total: ledger.total }
  );
  assert.equal(printedInvoice.rows[0].gstPercent, 5);
});

test('invoice applies flat coupon discount to taxable value before GST', function () {
  var item = {
    id: 2,
    sku: 'TEA-1',
    name: 'Packaged tea',
    hsn: '0902',
    price: 500,
    qty: 1
  };
  var ledger = pricing.computeTotals([item], 'FLAT50');
  var order = {
    id: 1001,
    date: '2026-11-29',
    customer: 'In-memory customer',
    paymentMode: 'cash',
    coupon: 'FLAT50',
    items: [item],
    subtotal: ledger.subtotal,
    discount: ledger.discount,
    tax: ledger.tax,
    total: ledger.total
  };
  var printedInvoice = invoice.computeInvoiceFigures(order);

  assert.deepEqual(
    { discount: printedInvoice.discount, tax: printedInvoice.tax, total: printedInvoice.total },
    { discount: 50, tax: 81, total: 531 }
  );
  assert.doesNotMatch(invoice.render(order), /Accountant Reconciliation Notice/);
});

test('invoice applies percent coupon to subtotal and honors its configured maximum discount', function () {
  var item = {
    id: 3,
    sku: 'TEA-2',
    name: 'Bulk packaged tea',
    hsn: '0902',
    price: 2000,
    qty: 1
  };
  var ledger = pricing.computeTotals([item], 'SAVE10');
  var printedInvoice = invoice.computeInvoiceFigures({ coupon: 'SAVE10', items: [item] });

  assert.deepEqual(
    { discount: printedInvoice.discount, tax: printedInvoice.tax, total: printedInvoice.total },
    { discount: 150, tax: 333, total: 2183 }
  );
  assert.equal(printedInvoice.total, ledger.total);
});

test('GST reconciliation matches invoice figures to the stored ledger figures', function () {
  var item = {
    id: 4,
    sku: 'RICE-2',
    name: 'Rice',
    hsn: '1006',
    price: 100,
    qty: 2
  };
  var ledger = pricing.computeTotals([item], '');
  var db = {
    orders: [{
      id: 1002,
      date: '2026-11-29',
      customer: 'In-memory customer',
      coupon: '',
      items: [item],
      subtotal: ledger.subtotal,
      discount: ledger.discount,
      tax: ledger.tax,
      total: ledger.total
    }]
  };

  var reconciliation = reports.getGstReconciliation(db);
  assert.equal(reconciliation.mismatchCount, 0);
  assert.equal(reconciliation.totalDelta, 0);
  assert.equal(reconciliation.rows[0].matched, true);
});
