// ============================================================================
// Seleção de retiro (multi-retiro). Fica ACIMA do RetiroProvider: busca a lista
// de retiros visíveis ao usuário (adm = todos; demais = do seu prédio), guarda
// o retiro selecionado e permite criar novos.
// ============================================================================

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { apiClient } from '../services/api/apiClient'
import { syncManager } from '../services/sync/syncManager'
import type { Retiro } from '../types'
import { useAuth } from './AuthContext'

const SEL_KEY = 'retiros-selecionado'
const LISTA_KEY = 'retiros-lista:'

function lerCache(key: string): Retiro[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(key) || 'null')
    return Array.isArray(v) ? v : null
  } catch {
    return null
  }
}

/** Mantém o retiro atual/salvo se ainda estiver na lista; senão, o primeiro. */
function escolher(lista: Retiro[], atual: string | null): string | null {
  const salvo = atual ?? localStorage.getItem(SEL_KEY)
  if (salvo && lista.some((r) => r.id === salvo)) return salvo
  return lista[0]?.id ?? null
}

interface SelectionValue {
  retiros: Retiro[]
  selectedId: string | null
  loading: boolean
  isAdmin: boolean
  select: (id: string) => void
  reload: () => Promise<void>
  criarRetiro: (input: Partial<Retiro>) => Promise<Retiro>
}

const Ctx = createContext<SelectionValue | null>(null)

export function RetiroSelectionProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const isAdmin = !!user?.acessos?.includes('adm')
  // Lista em cache (por usuário): abre o app na hora com a última lista conhecida
  // e atualiza em segundo plano — sem esperar o backend acordar.
  const cacheKey = LISTA_KEY + (user?.id ?? '')
  const [cache] = useState<Retiro[] | null>(() => lerCache(cacheKey))
  const [retiros, setRetiros] = useState<Retiro[]>(cache ?? [])
  const [selectedId, setSelectedId] = useState<string | null>(() => escolher(cache ?? [], null))
  const [loading, setLoading] = useState(!cache?.length)

  const aplicarLista = useCallback(
    (lista: Retiro[]) => {
      setRetiros(lista)
      setSelectedId((atual) => escolher(lista, atual))
      try {
        localStorage.setItem(cacheKey, JSON.stringify(lista))
      } catch {
        /* cota cheia: segue sem cache */
      }
    },
    [cacheKey],
  )

  const reload = useCallback(async () => {
    try {
      const lista = await apiClient.get<Retiro[]>('/retiros')
      aplicarLista(Array.isArray(lista) ? lista : [])
    } catch {
      // Sem rede/backend: mantém a lista em cache, se houver.
      if (!cache?.length) setRetiros([])
    } finally {
      setLoading(false)
    }
  }, [aplicarLista, cache])

  useEffect(() => {
    void reload()
  }, [reload])

  useEffect(() => {
    if (selectedId) localStorage.setItem(SEL_KEY, selectedId)
  }, [selectedId])

  const select = useCallback((id: string) => {
    // Garante que pendências do retiro atual subam antes de trocar.
    void syncManager.sync()
    setSelectedId(id)
  }, [])

  const criarRetiro = useCallback(
    async (input: Partial<Retiro>) => {
      const novo = await apiClient.post<Retiro>('/retiros', input)
      await reload()
      setSelectedId(novo.id)
      return novo
    },
    [reload],
  )

  const value: SelectionValue = {
    retiros,
    selectedId,
    loading,
    isAdmin,
    select,
    reload,
    criarRetiro,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useRetiroSelection(): SelectionValue {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useRetiroSelection deve ser usado dentro de <RetiroSelectionProvider>')
  return ctx
}
