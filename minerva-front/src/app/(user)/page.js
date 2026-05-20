"use client"
import { useState, useEffect } from "react"
import { getTeams, getEventos, getAsistenciaStats } from "../utils/supa"
import { createClient } from "../utils/client"
import CalendarView from "@/app/components/CalendarView"
import AssignedTasksCol from "@/app/components/AssignedTasksCol"
import DashboardAnnouncements from "@/app/components/DashboardAnnouncements"
import DashboardUpcomingEvents from "@/app/components/DashboardUpcomingEvents"
import DashboardAsistencia from "@/app/components/DashboardAsistencia"

export default function Home() {
  const [userId, setUserId] = useState(null)
  const [teams, setTeams] = useState([])
  const [eventos, setEventos] = useState([])
  const [asistenciaStats, setAsistenciaStats] = useState(null)
  const [activeTab, setActiveTab] = useState("inicio")
  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    let isMounted = true

    async function loadDashboardData() {
      const [sessionRes, teamsRes, eventosRes] = await Promise.all([
        createClient().auth.getSession(),
        getTeams(),
        getEventos(),
      ])
      if (!isMounted) return
      
      const currentUserId = sessionRes.data.session?.user?.id
      if (currentUserId) {
        setUserId(currentUserId)
        const { stats } = await getAsistenciaStats(currentUserId)
        if (isMounted && stats) setAsistenciaStats(stats)
      }
      setTeams(teamsRes.teams)
      setEventos(eventosRes.eventos)
    }

    loadDashboardData()
    return () => { isMounted = false }
  }, [])

  useEffect(() => {
    function handleResize() {
      setIsMobile(window.innerWidth <= 768)
    }
    handleResize()
    window.addEventListener("resize", handleResize)
    return () => window.removeEventListener("resize", handleResize)
  }, [])

  return (
    <div style={isMobile && activeTab === "inicio" ? { height: 'auto', display: 'flex', flexDirection: 'column' } : { height: 'calc(100vh - 120px)', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexShrink: 0 }}>
        <h1 style={{ fontFamily: "var(--font-display)", fontSize: "1.5rem", fontWeight: 700, color: "var(--on-surface)", margin: 0 }}>
          Inicio
        </h1>
        
        {isMobile && (
          <div className="db_mobile_tabs">
            <button 
              className={`db_tab_btn ${activeTab === "inicio" ? "active" : ""}`}
              onClick={() => setActiveTab("inicio")}
            >
              Inicio
            </button>
            <button 
              className={`db_tab_btn ${activeTab === "calendario" ? "active" : ""}`}
              onClick={() => {
                setActiveTab("calendario");
                setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
              }}
            >
              Calendario
            </button>
          </div>
        )}
      </div>

      {!isMobile ? (
        <div className="home_grid" style={{ flex: 1, minHeight: 0 }}>
          <div style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: 20, overflow: 'hidden' }}>
            <AssignedTasksCol userId={userId} teams={teams} />
            <DashboardAnnouncements />
          </div>
          
          <div style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: 20, overflow: 'hidden' }}>
            <DashboardAsistencia userId={userId} />
            <DashboardUpcomingEvents userId={userId} eventos={eventos} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
            <div className="home_card" style={{ flex: 1, padding: 0 }}>
              <div style={{ height: "100%" }}>
                <CalendarView userId={userId} eventos={eventos} />
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          {activeTab === "inicio" ? (
            <div className="home_grid_mobile_scroll" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <AssignedTasksCol userId={userId} teams={teams} />
              <DashboardUpcomingEvents userId={userId} eventos={eventos} asistenciaStats={asistenciaStats} />
              <DashboardAnnouncements />
            </div>
          ) : (
            <div className="home_grid_mobile_calendar" style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
              <div className="home_card" style={{ flex: 1, padding: 0, overflow: 'hidden' }}>
                <div style={{ height: "100%" }}>
                  <CalendarView userId={userId} eventos={eventos} />
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
