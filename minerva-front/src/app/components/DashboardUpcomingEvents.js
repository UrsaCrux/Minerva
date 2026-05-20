"use client"
import { useMemo } from "react"

export default function DashboardUpcomingEvents({ userId, eventos, asistenciaStats }) {
    const upcomingEventos = useMemo(() => {
        if (!eventos || eventos.length === 0) return []
        const now = new Date()
        return eventos
            .filter(e => {
                if (e.fin) return new Date(e.fin) >= now
                return new Date(e.inicio) >= now
            })
            .slice(0, 5)
    }, [eventos])

    return (
        <div className="home_card db_col_eventos">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                <h2 className="db_card_title" style={{ margin: 0 }}>Próximos Eventos</h2>
                {asistenciaStats && (
                    <div className="telemetry_chip" style={{
                        fontSize: '0.8rem',
                        padding: '4px 8px',
                        borderRadius: '4px',
                        background: 'var(--surface-container-high)',
                        border: 'var(--ghost-border)',
                        color: 'var(--secondary)',
                        fontFamily: 'var(--font-body)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6
                    }}>
                        <span style={{ color: 'var(--on-surface-variant)' }}>Asistencia:</span>
                        <span style={{ fontWeight: 600 }}>{asistenciaStats.percentage}%</span>
                    </div>
                )}
            </div>
            <div className="db_scroll_list">
                {!eventos ? (
                    <p style={{ color: "var(--on-surface-variant)", fontSize: "0.9rem" }}>Cargando eventos...</p>
                ) : upcomingEventos.length === 0 ? (
                    <p style={{ color: "var(--on-surface-variant)", fontSize: "0.9rem" }}>No hay eventos próximos.</p>
                ) : (
                    upcomingEventos.map(evento => {
                        const participation = evento.eventos_usuarios?.find(eu => eu.id_usuario === userId)
                        
                        let statusText = "No inscrito"
                        let statusClass = "status_none"
                        
                        if (participation) {
                            if (participation.asistencia === 1) {
                                statusText = "Confirmado"
                                statusClass = "status_confirmed"
                            } else if (participation.asistencia === 2) {
                                statusText = "Justificado"
                                statusClass = "status_absent"
                            } else {
                                statusText = "Pendiente de respuesta"
                                statusClass = "status_pending"
                            }
                        }

                        return (
                            <div key={evento.id_evento} className="db_evento_item">
                                <h3 className="db_evento_title">{evento.titulo}</h3>
                                <div className="db_evento_date">
                                    {new Date(evento.inicio).toLocaleDateString()} - {new Date(evento.inicio).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </div>
                                <div className={`db_evento_status ${statusClass}`}>
                                    {statusText}
                                </div>
                            </div>
                        )
                    })
                )}
            </div>
        </div>
    )
}
