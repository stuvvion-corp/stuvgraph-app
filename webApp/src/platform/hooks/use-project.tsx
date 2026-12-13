import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, errorMessage } from '@/platform/api';
import { selectProject, session } from '@/platform/session';
import type { ContentType, Doc, PanelSession, Project, Res } from '@/platform/types';

type Ctx = {
  /** Proyecto activo elegido (X-Project-Id); null = el que resuelva la API. */
  projectId: string | null;
  projects: Res<Project>[];
  current: Res<Project> | null;
  me: PanelSession | null;
  types: ContentType[];
  loading: boolean;
  error: string | null;
  select: (id: string) => void;
  reload: () => Promise<void>;
  reloadTypes: () => Promise<void>;
  can: (ability: string) => boolean;
};

const ProjectContext = createContext<Ctx | null>(null);

/** Contexto del área privada: sesión del panel, proyectos de la organización, proyecto activo y sus tipos de contenido. */
export function ProjectProvider({ children }: { children: ReactNode }) {
  const [projectId, setProjectId] = useState<string | null>(session.currentProject() ?? null);
  const [projects, setProjects] = useState<Res<Project>[]>([]);
  const [me, setMe] = useState<PanelSession | null>(null);
  const [types, setTypes] = useState<ContentType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => session.observeProject((id) => setProjectId(id ?? null)), []);

  const reloadTypes = useCallback(async () => {
    try { setTypes((await api.get<Doc<Res<ContentType>[]>>('api/v1/content-types')).data.map((r) => r.attributes)); }
    catch { setTypes([]); }
  }, []);

  const reload = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      let s: PanelSession;
      try {
        s = (await api.get<Doc<Res<PanelSession>>>('api/v1/session')).data.attributes;
      } catch (e) {
        // Proyecto recordado que ya no es de esta organización (401): se olvida y se reintenta con el de la API.
        if (session.currentProject()) { selectProject(null); s = (await api.get<Doc<Res<PanelSession>>>('api/v1/session')).data.attributes; }
        else throw e;
      }
      const list = (await api.get<Doc<Res<Project>[]>>('api/v1/projects')).data;
      setMe(s); setProjects(list);
      if (s.projectId) await reloadTypes(); else setTypes([]);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [reloadTypes]);

  useEffect(() => { void reload(); }, [reload, projectId]);

  const value = useMemo<Ctx>(() => {
    const activeId = me?.projectId ?? null;
    const abilities = new Set(me?.abilities ?? []);
    return {
      projectId, projects, me, types, loading, error, reload, reloadTypes,
      current: projects.find((p) => p.id === activeId) ?? null,
      select: (id) => selectProject(id),
      can: (ability) => {
        if (abilities.has('*') || abilities.has(ability)) return true;
        const [resource] = ability.split(':');
        return abilities.has(`${resource}:*`);
      },
    };
  }, [projectId, projects, me, types, loading, error, reload, reloadTypes]);

  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>;
}

export function useProject(): Ctx {
  const ctx = useContext(ProjectContext);
  if (ctx) return ctx;
  // Fuera del área privada (login): valores neutros.
  return {
    projectId: null, projects: [], current: null, me: null, types: [], loading: false, error: null,
    select: () => {}, reload: async () => {}, reloadTypes: async () => {}, can: () => false,
  };
}
