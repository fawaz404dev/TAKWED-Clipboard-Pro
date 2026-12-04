type Incident = {severity:'warning' | 'error';subsystem:'renderer' | 'ipc' | 'maintenance';correlationId?:string;retryable?:boolean}

export function lifecycleDiagnostics() {
  const entries: ({at:string;event:string;state:string;severity:'info' | Incident['severity']} & Partial<Omit<Incident,'severity'>>)[] = []
  const log = (event:string,state:string,incident?:Incident) => {
    entries.push({at:new Date().toISOString(),event,state,severity:'info',...incident})
    if (entries.length > 80) entries.shift()
  }
  return {log,read:()=>entries.slice()}
}
