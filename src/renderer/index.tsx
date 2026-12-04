import { Component, lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { MotionConfig } from 'motion/react'
import type { View } from '../shared/model'
import { language, useText } from './i18n'
import { Button, DeskNotice, Notification, readResult } from './ui'
import { MainWorkspace, StartupMessage } from './workspace'
import { Popup } from './popup'
import { Overlay } from './overlay'
import './styles.css'
import './toolbar.css'
import './fonts.css'

const view = (new URLSearchParams(location.search).get('view') ?? 'main') as View
const Editor = lazy(() => import('./editor'))
const client = new QueryClient({
  defaultOptions: { queries: { staleTime:Infinity, retry:false, refetchOnWindowFocus:false, gcTime:view === 'popup' ? 45_000 : 300_000 } },
})

function Desktop() {
  const [notice,setNotice] = useState<{key:string;error:boolean}>()
  const notify = useCallback((key:string,error=false) => setNotice({key,error}),[])
  const dismiss = useCallback(() => setNotice(undefined),[])
  const settings = useQuery({
    queryKey:['settings'],
    queryFn:async () => readResult(await window.takwed.getSettings()),
  })
  const prefs = settings.data
  useEffect(() => {
    let historyTimer: number | undefined
    const change = window.takwed.onChanged(() => void client.invalidateQueries())
    const historyChange=window.takwed.onHistoryChanged(() => {
      if (historyTimer !== undefined) return
      historyTimer = window.setTimeout(() => {
        historyTimer = undefined
        void client.invalidateQueries({predicate:({queryKey:[key,filter]}) =>
          key==='overview-activity' || key==='workspace-search' || key==='health' || key==='storage' ||
          (key==='records' && typeof filter==='object' && filter!==null && 'scope' in filter && filter.scope==='history')})
      },60)
    })
    const settingsChange = window.takwed.onSettingsChanged(() => {
      void client.invalidateQueries({queryKey:['settings'],exact:true})
      void client.invalidateQueries({queryKey:['health'],exact:true})
    })
    const notice = window.takwed.onNotice(code => notify('errors.' + code,code !== 'PASTE_MANUAL'))
    const shown = window.takwed.onShown(() => void client.invalidateQueries())
    return () => {window.clearTimeout(historyTimer);change();historyChange();settingsChange();notice();shown()}
  },[notify])
  useEffect(() => {
    if (!prefs) return
    const root = document.documentElement
    root.lang = prefs.locale
    root.dir = prefs.locale === 'ar-EG' ? 'rtl' : 'ltr'
    root.dataset.theme = prefs.theme
    root.dataset.motion = prefs.reducedMotion ? 'reduced' : 'system'
    root.dataset.density = prefs.compact ? 'compact' : 'comfortable'
    if (language.language !== prefs.locale) void language.changeLanguage(prefs.locale)
  },[prefs])
  let screen: ReactNode
  if (view === 'overlay') screen = <Overlay prefs={prefs}/>
  else if (!prefs) screen = <StartupMessage text={settings.isError ? 'startError' : 'loading'} />
  else if (view === 'popup') screen = <Popup settings={prefs}/>
  else if (view === 'editor') screen = <Suspense fallback={<StartupMessage text="loading"/>}><Editor settings={prefs}/></Suspense>
  else screen = <MainWorkspace settings={prefs}/>
  return <MotionConfig reducedMotion={prefs?.reducedMotion ? 'always' : 'user'}>
    <DeskNotice.Provider value={notify}>
      {screen}
      {notice && <Notification value={notice} dismiss={dismiss} seconds={prefs?.toastDuration}/>}
    </DeskNotice.Provider>
  </MotionConfig>
}

function InterruptedView({retry}:{retry:()=>void}) {
  const t = useText()
  return <div className="list-state">
    <p role="alert">{t('viewInterrupted')}</p>
    <Button onClick={retry}>{t('retry')}</Button>
    {view === 'overlay' && <Button onClick={() => void window.takwed.cancelCapture()}>{t('cancel')}</Button>}
  </div>
}

class ViewBoundary extends Component<{children:ReactNode},{failed:boolean}> {
  state = {failed:false}

  static getDerivedStateFromError() { return {failed:true} }

  render() {
    return this.state.failed ? <InterruptedView retry={() => this.setState({failed:false})}/> : this.props.children
  }
}

createRoot(document.getElementById('root')!,{onCaughtError:()=>undefined}).render(
  <QueryClientProvider client={client}><ViewBoundary><Desktop/></ViewBoundary></QueryClientProvider>,
)
