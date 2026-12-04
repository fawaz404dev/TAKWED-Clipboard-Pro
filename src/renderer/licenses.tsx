import notices from '../../THIRD_PARTY_NOTICES.md?raw'
import projectLicense from '../../LICENSE?raw'
import trademarkPolicy from '../../TRADEMARK_POLICY.md?raw'
import { useText } from './i18n'

const fonts=Object.entries(import.meta.glob('../../assets/fonts/licenses/*-OFL.txt',{query:'?raw',import:'default',eager:true}) as Record<string,string>)

export default function LicenseTexts() {
  const t=useText()
  return <div className="license-texts">
    <details><summary>GPL-3.0-only</summary><pre dir="ltr">{projectLicense}</pre></details>
    <details><summary>{t('trademarkPolicy')}</summary><pre dir="ltr">{trademarkPolicy}</pre></details>
    <details><summary>{t('licenses')}</summary><pre dir="ltr">{notices}</pre></details>
    {fonts.map(([file,license]) => <details key={file}>
      <summary dir="ltr">{file.split('/').at(-1)?.replace('-OFL.txt','')}</summary><pre dir="ltr">{license}</pre>
    </details>)}
  </div>
}
