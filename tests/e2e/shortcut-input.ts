import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { expect } from '@playwright/test'

export async function shortcutInput() {
  // The guard runs before TAKWED. It observes forwarding and swallows only fixture
  // keystrokes so a failed test cannot open the system capture or clipboard UI.
  const driver = spawn('powershell.exe',['-NoProfile','-NonInteractive','-Sta','-File',join(process.cwd(),'scripts','shortcut-input-fixture.ps1')],
    {windowsHide:true,stdio:['pipe','pipe','pipe']})
  const done = once(driver,'close')
  const counts = {ready:0,sent:0,forwarded:0,masked:0,'clipboard-burst':0,'paste-forwarded':0,'foreign-focus':0}
  let error = ''
  driver.stderr.setEncoding('utf8').on('data',chunk => {error += chunk})
  const lines = createInterface({input:driver.stdout})
  lines.on('line',line => {
    if (Object.hasOwn(counts,line)) counts[line as keyof typeof counts]++
  })
  const close = async () => {
    driver.stdin.end()
    await done
  }
  try {
    await expect.poll(() => counts.ready,{message:'Windows input guard did not start',timeout:12_000}).toBe(1)
  } catch (reason) {
    await close()
    if (error) throw new Error(error,{cause:reason})
    throw reason
  }
  return {
    counts,close,
    async press(command:string) {
      const next = counts.sent+1
      driver.stdin.write(command+'\n')
      await expect.poll(() => counts.sent).toBe(next)
    },
  }
}
