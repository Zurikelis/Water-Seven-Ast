import {useEffect,useState} from 'react'
import {ApiError,publicApi} from '@/lib/api'
export function useRegistroDisponible(enabled=true){
  const [attempt,setAttempt]=useState(0)
  const [result,setResult]=useState<{attempt:number;state:'available'|'unavailable'|'error';error?:string}|null>(null)
  useEffect(()=>{
    if(!enabled)return
    const controller=new AbortController()
    publicApi('/registro-juntas/disponibilidad',{signal:controller.signal}).then(()=>{
      if(!controller.signal.aborted)setResult({attempt,state:'available'})
    }).catch((error:Error)=>{
      if(!controller.signal.aborted)setResult({attempt,state:error instanceof ApiError&&error.status===404?'unavailable':'error',error:error.message})
    })
    return()=>controller.abort()
  },[enabled,attempt])
  return {state:enabled&&result?.attempt===attempt?result.state:'loading',error:result?.error,retry:()=>setAttempt(value=>value+1)}
}
