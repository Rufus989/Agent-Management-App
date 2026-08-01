const ensureAuthenticated = (req, res, next) => {
  if (!req.session.user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
};

// Owners manage their team and the board; dispatchers plan routes but don't
// manage billing/team; techs only ever see their own assigned schedule.
// 'admin' is kept as an alias for 'owner' for accounts created before roles
// existed (the seeded admin@hermes.com user).
const ensureRole = (...roles) => (req, res, next) => {
  const role = req.session.user && req.session.user.role;
  const normalized = role === 'admin' ? 'owner' : role;
  if (!roles.includes(normalized)) {
    return res.status(403).json({ error: `Forbidden: requires ${roles.join(' or ')} access` });
  }
  next();
};

const ensureHasAccount = (req, res, next) => {
  if (!req.session.user || !req.session.user.accountId) {
    return res.status(409).json({ error: 'This account has no shop set up yet.' });
  }
  next();
};

module.exports = { ensureAuthenticated, ensureRole, ensureHasAccount };
