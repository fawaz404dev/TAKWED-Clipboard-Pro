import { lazy, Suspense, useId, useRef, useState } from 'react'
import {
  ArrowDown, ArrowUpRight, Camera, ClipboardList, CodeXml, ExternalLink, Globe, Laptop,
  LockKeyhole, Mail, MapPin, MessageCircle, Phone, RefreshCw, Scale, ShieldCheck, Zap,
} from 'lucide-react'
import productLogo from '../../assets/brand/takwed-clipboard-pro-full-logo.png'
import companyLogo from '../../assets/company/takwed-company-logo.png'
import teamPhoto from '../../assets/company/takwed-team.webp'
import founderPhoto from '../../assets/company/fawaz-gomaa.webp'
import type { RouteInput } from '../shared/api'
import type { Preferences } from '../shared/model'
import { useText } from './i18n'
import { useHealth } from './pages'
import { ActionError, Button, Sheet, useAction } from './ui'
import './about.css'

const LicenseTexts = lazy(() => import('./licenses'))
const features = [
  {title:'aboutClipboardTitle',body:'aboutClipboardBody',icon:ClipboardList,color:'blue',action:'history',label:'aboutOpenHistory'},
  {title:'quickPaste',body:'aboutPasteBody',icon:Zap,color:'orange',action:'quickPaste',label:'aboutOpenPaste'},
  {title:'aboutCaptureTitle',body:'aboutCaptureBody',icon:Camera,color:'violet',action:'capture',label:'capture'},
  {title:'aboutVaultTitle',body:'aboutVaultBody',icon:LockKeyhole,color:'green',action:'vault',label:'aboutOpenVault'},
] as const
const services = ['aboutServiceDevelopment','aboutServicePlatforms','aboutServiceMarketing','aboutServiceDesign'] as const

type Feature = (typeof features)[number]['action']
type Link = RouteInput<'app:link'>

export default function AboutPage({settings,go}: {settings:Preferences;go:(page:'history'|'vault')=>void}) {
  const t = useText()
  const health = useHealth()
  const actions = useAction()
  const update = useAction()
  const featuresTitle = useRef<HTMLHeadingElement>(null)
  const [version,setVersion] = useState<{version:string|null;newer:boolean}>()
  const [licenses,setLicenses] = useState(false)
  const id = useId()
  const links = (key:Link) => {void actions.run(() => window.takwed.openLink(key))}
  const explore = () => {
    const title = featuresTitle.current
    if (!title) return
    const reduced = settings.reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    title.focus({preventScroll:true})
    title.scrollIntoView({block:'start',behavior:reduced ? 'instant' : 'smooth'})
  }
  const openFeature = (action:Feature) => {
    if (action === 'quickPaste') void actions.run(() => window.takwed.show('popup'))
    else if (action === 'capture') void actions.run(window.takwed.startCapture)
    else go(action)
  }

  return <div className="about-page">
    <section className="about-hero" aria-labelledby={id+'-product'}>
      <div className="about-hero-copy">
        <div className="about-platform">
          <Laptop size={17} aria-hidden="true"/>
          <bdi dir="ltr">Windows x64</bdi>
          {health.data && <bdi dir="ltr" className="about-version">v{health.data.version}</bdi>}
        </div>
        <h1 id={id+'-product'}><span><bdi dir="ltr">TAKWED</bdi></span>{' '}<span><bdi dir="ltr">Clipboard Pro</bdi></span></h1>
        <p className="about-strap">{t('aboutProductStrap')}</p>
        <p className="about-hero-body">{t('aboutProductBody')}</p>
        <Button className="about-explore" icon={ArrowDown} onClick={explore}>{t('aboutExplore')}</Button>
      </div>
      <div className="about-product-art">
        <img src={productLogo} alt="" width={1448} height={1086} decoding="async"/>
      </div>
    </section>

    <section className="about-block" aria-labelledby={id+'-features'}>
      <h2 id={id+'-features'} ref={featuresTitle} tabIndex={-1}>{t('aboutFeatures')}</h2>
      <div className="about-features">
        {features.map(({title,body,icon:Icon,color,action,label}) => {
          const hotkey = action === 'quickPaste' && health.data?.winVStatus === 'registered' ? 'Win+V'
            : action === 'quickPaste' && health.data?.pasteShortcutRegistered ? settings.pasteShortcut
            : action === 'capture' && health.data?.printScreenStatus === 'registered' ? 'Print Screen'
            : action === 'capture' && health.data?.captureShortcutRegistered ? settings.captureShortcut : undefined
          return <article key={action} className={'about-feature about-feature-'+color}>
            <div className="about-feature-head">
              <span className="about-feature-icon"><Icon size={24} aria-hidden="true"/></span>
              {hotkey && <kbd dir="ltr">{hotkey}</kbd>}
            </div>
            <h3>{t(title)}</h3>
            <p>{t(body)}</p>
            <Button icon={ArrowUpRight} className="about-feature-action directional" disabled={actions.busy}
              onClick={() => openFeature(action)}>{t(label)}</Button>
          </article>
        })}
      </div>
      <div className="about-privacy">
        <ShieldCheck size={26} aria-hidden="true"/>
        <div><h3>{t('aboutPrivacyTitle')}</h3><p>{t('aboutPrivacyBody')}</p></div>
      </div>
    </section>

    <section className="about-block about-developer" aria-labelledby={id+'-developer'}>
      <h2 id={id+'-developer'}>{t('aboutDeveloper')}</h2>
      <div className="about-company">
        <div className="about-company-copy">
          <img className="about-company-logo" src={companyLogo} alt={t('aboutCompanyName')}
            width={2754} height={1154}/>
          <h3>{t('aboutCompanyName')}</h3>
          <p>{t('aboutCompanyBody')}</p>
          <p className="about-company-location"><MapPin size={16} aria-hidden="true"/>{t('aboutCompanyOrigin')}</p>
        </div>
        <figure className="about-team">
          <img src={teamPhoto} alt={t('aboutTeamPhoto')} width={1672} height={941}/>
          <figcaption>
            <span>{t('aboutTeam')}</span>
            <Button className="about-team-link" icon={ExternalLink} disabled={actions.busy}
              onClick={() => links('companyTeam')}>{t('aboutMeetTeam')}</Button>
          </figcaption>
        </figure>
      </div>
      <div className="about-company-details">
        <article className="about-founder">
          <img className="about-founder-portrait" src={founderPhoto} alt={t('aboutFounderName')} width={1048} height={941}/>
          <div>
            <p className="about-role">{t('aboutFounderRole')}</p>
            <h3>{t('aboutFounderName')}</h3>
            <p>{t('aboutFounderBody')}</p>
          </div>
        </article>
        <article className="about-services">
          <span className="about-company-icon"><CodeXml size={22} aria-hidden="true"/></span>
          <div>
            <h3>{t('aboutCompanyServices')}</h3>
            <ul>{services.map(service => <li key={service}>{t(service)}</li>)}</ul>
          </div>
        </article>
      </div>
      <div className="about-contact">
        <div>
          <h3>{t('aboutContact')}</h3>
          <address>
            <span><MapPin size={16} aria-hidden="true"/>{t('aboutAddress')}</span>
            <span><Phone size={16} aria-hidden="true"/><bdi dir="ltr">+20 111 193 3193</bdi></span>
          </address>
        </div>
        <div className="actions">
          <Button icon={Globe} disabled={actions.busy} onClick={() => links('website')}>{t('website')}</Button>
          <Button icon={Mail} disabled={actions.busy} onClick={() => links('support')}><bdi dir="ltr">info@takwed.net</bdi></Button>
          <Button icon={MessageCircle} disabled={actions.busy} onClick={() => links('companyWhatsApp')}>{t('aboutWhatsApp')}</Button>
        </div>
      </div>
    </section>

    <footer className="about-product-meta">
      <section aria-labelledby={id+'-license'}>
        <div className="about-meta-heading"><Scale size={19} aria-hidden="true"/><h2 id={id+'-license'}>{t('aboutOpenSource')}</h2></div>
        <p>{t('license')}</p>
        <div className="actions">
          <Button icon={ExternalLink} disabled={actions.busy} onClick={() => links('github')}>{t('github')}</Button>
          <Button onClick={() => setLicenses(true)}>{t('licenses')}</Button>
        </div>
      </section>
      <section aria-labelledby={id+'-updates'}>
        <div className="about-meta-heading"><RefreshCw size={18} aria-hidden="true"/><h2 id={id+'-updates'}>{t('updates')}</h2></div>
        {health.data && <p><bdi dir="ltr">v{health.data.version}</bdi></p>}
        <div className="actions">
          <Button disabled={update.busy} onClick={() => {
            setVersion(undefined)
            void update.run(window.takwed.updateCheck).then(result => {if (result.ok) setVersion(result.data)})
          }}>{t(update.busy ? 'working' : 'checkUpdates')}</Button>
          {version?.newer && <Button icon={ExternalLink} disabled={actions.busy}
            onClick={() => links('releases')}>{t('githubReleases')}</Button>}
        </div>
        <ActionError messageKey={update.error}/>
        {version && <p role="status">{version.newer && version.version ? t('newRelease',{version:version.version}) :
          t(version.version ? 'currentRelease' : 'noRelease')}</p>}
      </section>
    </footer>

    {licenses && <Sheet title="licenses" description="licensesIntro" close={() => setLicenses(false)}>
      <Suspense fallback={<p role="status">{t('loading')}</p>}><LicenseTexts/></Suspense>
    </Sheet>}
  </div>
}
