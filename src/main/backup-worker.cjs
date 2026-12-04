/* global require */
/* eslint-disable @typescript-eslint/no-require-imports */
const { parentPort, workerData } = require('node:worker_threads')
async function derive({message,salt}) {
  const sodium = require('libsodium-wrappers-sumo')
  try {
    await sodium.ready
    const key = sodium.crypto_pwhash(32,message,salt,3,64 * 1024 * 1024,sodium.crypto_pwhash_ALG_ARGON2ID13)
    parentPort.postMessage(key,[key.buffer])
  } finally {
    message.fill(0)
  }
}

function compact({path}) {
  const Database = require('better-sqlite3')
  const db = new Database(path,{fileMustExist:true})
  try { db.exec('VACUUM') } finally { db.close() }
  parentPort.postMessage(undefined)
}

async function run() {
  try {
    if (workerData.action === 'derive') await derive(workerData)
    else if (workerData.action === 'compact') compact(workerData)
    else throw new Error('Unknown backup worker action')
  } finally { parentPort.close() }
}

void run()
