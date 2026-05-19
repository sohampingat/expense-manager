import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import morgan from 'morgan';

dotenv.config();

const app = express();
app.use(express.json());
app.use(cors());
app.use(morgan('dev'));

const PORT = Number(process.env.PORT || 4003);
const VALID_STATE_CODES = new Set([
  '01', '02', '03', '04', '05', '06', '07', '08', '09', '10',
  '11', '12', '13', '14', '15', '16', '17', '18', '19', '20',
  '21', '22', '23', '24', '25', '26', '27', '29', '30', '31',
  '32', '33', '34', '35', '36', '37', '38',
  '97', '99',
]);

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9][Z][A-Z0-9]$/;

const roundToTwo = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

app.get('/health', (_req, res) => {
  res.json({ status: 'OK', service: 'gst-engine' });
});

app.post('/api/gst/validate/gstin', (req, res) => {
  const rawGstin = req.body.gstin;

  if (!rawGstin) {
    return res.status(400).json({ error: 'Missing GSTIN' });
  }

  const gstin = String(rawGstin).toUpperCase().trim();

  if (gstin.length !== 15) {
    return res.status(400).json({ error: 'Invalid GSTIN length' });
  }

  if (!GSTIN_REGEX.test(gstin)) {
    return res.status(400).json({ error: 'Invalid GSTIN format' });
  }

  const stateCode = gstin.slice(0, 2);
  if (!VALID_STATE_CODES.has(stateCode)) {
    return res.status(400).json({ error: 'Invalid GSTIN state code' });
  }

  res.json({
    valid: true,
    stateCode,
    pan: gstin.slice(2, 12),
    entityCode: gstin[12],
    checksumStatus: 'not_implemented',
  });
});

app.post('/api/gst/determine-supply', (req, res) => {
  const companyStateCode = String(req.body.companyStateCode || '').trim();
  const vendorGstin = String(req.body.vendorGstin || '').toUpperCase().trim();

  if (!companyStateCode || !vendorGstin) {
    return res.status(400).json({ error: 'companyStateCode and vendorGstin are required' });
  }

  if (!GSTIN_REGEX.test(vendorGstin)) {
    return res.status(400).json({ error: 'Invalid GSTIN format' });
  }

  const vendorStateCode = vendorGstin.slice(0, 2);
  const supplyType = vendorStateCode === companyStateCode ? 'INTRA_STATE' : 'INTER_STATE';

  res.json({ supplyType, companyStateCode, vendorStateCode });
});

app.post('/api/gst/calculate', (req, res) => {
  const taxableAmount = Number(req.body.taxableAmount);
  const gstRate = Number(req.body.gstRate);
  const supplyType = String(req.body.supplyType || '').toUpperCase();
  const cessAmount = Number(req.body.cessAmount || 0);

  if (!Number.isFinite(taxableAmount) || !Number.isFinite(gstRate)) {
    return res.status(400).json({ error: 'taxableAmount and gstRate must be numeric' });
  }

  if (!['INTRA_STATE', 'INTER_STATE'].includes(supplyType)) {
    return res.status(400).json({ error: 'supplyType must be INTRA_STATE or INTER_STATE' });
  }

  const taxAmount = roundToTwo((taxableAmount * gstRate) / 100);
  const response = {
    taxableAmount: roundToTwo(taxableAmount),
    gstRate,
    supplyType,
    cessAmount: roundToTwo(cessAmount),
    cgstAmount: 0,
    sgstAmount: 0,
    igstAmount: 0,
    totalTaxAmount: taxAmount,
    invoiceTotal: 0,
  };

  if (supplyType === 'INTRA_STATE') {
    response.cgstAmount = roundToTwo(taxAmount / 2);
    response.sgstAmount = roundToTwo(taxAmount / 2);
  } else {
    response.igstAmount = taxAmount;
  }

  response.invoiceTotal = roundToTwo(
    response.taxableAmount +
      response.cgstAmount +
      response.sgstAmount +
      response.igstAmount +
      response.cessAmount
  );

  res.json(response);
});

app.listen(PORT, () => {
  console.log(`GST engine running on port ${PORT}`);
});
