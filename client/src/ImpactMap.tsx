import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, jsonBody } from './api';
import { points, roads, routeDirectionArrows, shortestRoute } from './roadGraph';

export default function ImpactMap({ government }: { government: boolean }) {
  const { t } = useTranslation();
  const [start, setStart] = useState('home');
  const [end, setEnd] = useState('hospital');
  const [roadStatuses, setRoadStatuses] = useState<Record<string, boolean>>({});
  const [roadCount, setRoadCount] = useState(1);
  const [selectedRoadIds, setSelectedRoadIds] = useState<string[]>([]);
  const [action, setAction] = useState<'BLOCKED' | 'OPEN'>('BLOCKED');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const loadStatuses = () => {
      void api<{ roads: { road_id: string; blocked: boolean }[] }>('/impactmap/road-statuses')
        .then(data => { if (active) setRoadStatuses(Object.fromEntries(data.roads.map(row => [row.road_id, row.blocked]))); })
        .catch(() => { if (active) setMessage(t('validation.generic')); });
    };
    loadStatuses();
    window.addEventListener('focus', loadStatuses);
    return () => { active = false; window.removeEventListener('focus', loadStatuses); };
  }, [t]);

  const { closed, restricted } = useMemo(() => {
    const closed = new Set<string>(), restricted = new Set<string>();
    for (const [id, blocked] of Object.entries(roadStatuses)) if (blocked) closed.add(id);
    return { closed, restricted };
  }, [roadStatuses]);
  const previewClosed = new Set(closed), previewRestricted = new Set(restricted);
  for (const id of selectedRoadIds) {
    previewClosed.delete(id);
    previewRestricted.delete(id);
    if (action === 'BLOCKED') previewClosed.add(id);
  }
  const route = shortestRoute(start, end, previewClosed, previewRestricted);
  const routeEdges = new Set(route?.edges ?? []);
  const routeArrows = route ? routeDirectionArrows(route.nodes, route.edges) : [];
  const names: Record<string, string> = {
    home: t('civic.home'), student1: t('civic.student1'), student2: t('civic.student2'), school: t('civic.school'), hospital: t('civic.hospital'), hall: t('civic.hall'), park: t('civic.park'), library: t('civic.library'), deadend: t('civic.deadEnd'),
  };
  const label = (id: string) => names[id] ?? t('civic.intersection');
  const roadName = (id: string) => t('civic.road.' + id, { defaultValue: roads.find(road => road.id === id)?.name ?? id });
  const toggleRoad = (id: string) => {
    setMessage('');
    setSelectedRoadIds(current => current.includes(id) ? current.filter(item => item !== id) : current.length < roadCount ? [...current, id] : current);
  };
  const changeCount = (count: number) => { setRoadCount(count); setSelectedRoadIds(current => current.slice(0, count)); setMessage(''); };
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (selectedRoadIds.length !== roadCount) return;
    setBusy(true); setMessage('');
    try {
      await api('/impactmap/road-statuses', { method: 'PUT', body: jsonBody({ roadIds: selectedRoadIds, status: action }) });
      setRoadStatuses(current => ({ ...current, ...Object.fromEntries(selectedRoadIds.map(id => [id, action === 'BLOCKED'])) }));
      setMessage(t('civic.roadStatusSaved'));
    } catch { setMessage(t('validation.generic')); } finally { setBusy(false); }
  };

  return <section className="impact-map">
    <div className="map-toolbar">
      <label>{t('civic.from')}<select value={start} onChange={event => setStart(event.target.value)}>{points.filter(point => point.type !== 'junction').map(point => <option key={point.id} value={point.id}>{label(point.id)}</option>)}</select></label>
      <label>{t('civic.to')}<select value={end} onChange={event => setEnd(event.target.value)}>{points.filter(point => point.type !== 'junction').map(point => <option key={point.id} value={point.id}>{label(point.id)}</option>)}</select></label>
    </div>
    <p className="live-map-note">{t('civic.simulated')}</p>
    <div className="map-canvas">
      <div className="map-image-stage" role="group" aria-label={t('civic.mapAlt')}>
        <img className="map-image" src="/community-street-map.png" alt={t('civic.mapAlt')} draggable={false}/>
        <svg viewBox="0 0 1400 720" preserveAspectRatio="none" role="group" aria-label={t('civic.mapAlt')}>
          <title>{t('civic.mapAlt')}</title>
          {/* The source diagram has an unrelated red pen stroke in this blank lower margin. */}
          <rect x="730" y="590" width="160" height="130" fill="#fff" pointerEvents="none" aria-hidden="true"/>
          {roads.map(road => {
            const isClosed = previewClosed.has(road.id), isRestricted = previewRestricted.has(road.id);
            const isSelected = selectedRoadIds.includes(road.id), isRoute = routeEdges.has(road.id);
            const status = isClosed ? t('civic.closed') : isRestricted ? t('civic.restricted') : t('civic.open');
            return <g key={road.id}>
              {isSelected && <path d={road.path} className="road-selection-halo" aria-hidden="true" pointerEvents="none"/>}
              {(isClosed || isRestricted || isRoute) && <path d={road.path} className={`road ${isClosed ? 'road-closed' : isRestricted ? 'road-restricted' : 'road-route'}`} aria-hidden="true" pointerEvents="none"/>}
              {government && <path d={road.path} className="road-target" role="button" tabIndex={0} aria-pressed={isSelected} pointerEvents="stroke" aria-label={`${roadName(road.id)} · ${status}`} onClick={() => toggleRoad(road.id)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggleRoad(road.id); } }}/>}
            </g>;
          })}
          {routeArrows.map(arrow => <path key={arrow.edge} d="M -5 -4 L 0 0 L -5 4" className="travel-arrow" transform={`translate(${arrow.x} ${arrow.y}) rotate(${arrow.angle})`} aria-hidden="true" pointerEvents="none"/>)}
          {points.map(point => <g key={point.id} className="map-marker" role={government ? 'button' : undefined} tabIndex={government && point.type !== 'junction' ? 0 : -1} aria-label={label(point.id)} onClick={() => { if (government && point.type !== 'junction') setStart(point.id); }} onKeyDown={event => { if (government && point.type !== 'junction' && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); setStart(point.id); } }}><circle cx={point.x} cy={point.y} r={point.type === 'junction' ? 7 : 18} fill="transparent" stroke="transparent" pointerEvents="all"/></g>)}
        </svg>
      </div>
      <div className="map-legend"><span><i className="legend-swatch swatch-closed"/> {t('civic.closed')}</span><span><i className="legend-swatch swatch-route"/> {t('civic.route')}</span>{government && <span><i className="legend-swatch swatch-selected"/> {t('civic.selectedRoads')}</span>}</div>
      {government && <form className="road-status-form" onSubmit={event => void save(event)}><h3>{t('civic.manageRoadStatus')}</h3><div className="road-status-controls">
        <label>{t('civic.numberOfRoads')}<select value={roadCount} onChange={event => changeCount(Number(event.target.value))}>{roads.map((_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}</select></label>
        <div className="road-area-control"><span>{t('civic.roadAreas')}</span><details className="road-area-dropdown"><summary>{t('civic.selectedRoads')}: {selectedRoadIds.length} / {roadCount}</summary><div className="road-area-options">{roads.map(road => <label key={road.id}><input type="checkbox" checked={selectedRoadIds.includes(road.id)} disabled={!selectedRoadIds.includes(road.id) && selectedRoadIds.length >= roadCount} onChange={() => toggleRoad(road.id)}/><span>{roadName(road.id)}</span><small>{previewClosed.has(road.id) ? t('civic.closed') : previewRestricted.has(road.id) ? t('civic.restricted') : t('civic.open')}</small></label>)}</div></details></div>
        <label>{t('civic.areaStatus')}<select value={action} onChange={event => setAction(event.target.value as 'BLOCKED' | 'OPEN')}><option value="BLOCKED">{t('civic.block')}</option><option value="OPEN">{t('civic.unblock')}</option></select></label>
      </div><button className="button button-primary" disabled={busy || selectedRoadIds.length !== roadCount}>{busy ? t('common.loading') : t('civic.applyRoadStatus')}</button>{message && <p role="status">{message}</p>}</form>}
    </div>{!route && <p role="alert" className="alert alert-error">{t('civic.noRoute')}</p>}
  </section>;
}
