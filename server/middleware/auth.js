import jwt from 'jsonwebtoken';

export function requireAdmin(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ message: 'Admin token required.' });
  }

  try {
    req.admin = jwt.verify(token, process.env.JWT_SECRET || 'dev_secret_change_me');
    return next();
  } catch {
    return res.status(401).json({ message: 'Invalid or expired admin token.' });
  }
}

export function requireCustomer(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ message: 'Customer login required.' });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET || 'dev_secret_change_me');
    if (payload.role !== 'customer') {
      return res.status(403).json({ message: 'Customer account required.' });
    }
    req.customer = payload;
    return next();
  } catch {
    return res.status(401).json({ message: 'Invalid or expired customer login.' });
  }
}
