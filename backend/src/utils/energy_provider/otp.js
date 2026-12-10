const crypto = require('crypto');
<<<<<<< HEAD
/**
 * Generate a 6 digit OTP.
 */
=======

>>>>>>> 89b9dfa6d6ef85e15e018a77a195206c8abc5cac
const generateOtp = () => crypto.randomInt(100000, 1000000).toString();

module.exports = { generateOtp };

