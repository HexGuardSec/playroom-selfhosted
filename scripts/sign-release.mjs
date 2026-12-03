// Maintainer only, offline: signs a portable archive.
//   node scripts/sign-release.mjs <archive> <version> <private-key.pem>
// Writes update-<version>.json next to the archive. Upload both to the GitHub release.
// The private key never goes in Git. The public key is portable/update-key.pem.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { manifestText } from '../portable/update.js';

const [archive, version, keyFile] = process.argv.slice(2);
if (!archive || !version || !keyFile) {
  console.error('Usage: node scripts/sign-release.mjs <archive> <version> <private-key.pem>');
  process.exit(1);
}
const file = path.basename(archive);
const sha256 = crypto.createHash('sha256').update(fs.readFileSync(archive)).digest('hex');
const signature = crypto.sign(null, Buffer.from(manifestText({ version, file, sha256 })), crypto.createPrivateKey(fs.readFileSync(keyFile))).toString('base64');
const out = path.join(path.dirname(archive), `update-${version}.json`);
fs.writeFileSync(out, JSON.stringify({ version, file, sha256, signature }, null, 2));
console.log(`Signed ${file} -> ${out}`);
