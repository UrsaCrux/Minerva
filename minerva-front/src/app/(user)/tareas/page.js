"use client"
import { useEffect, useState, useCallback } from "react"
import { getActiveTasksWithProfiles, getCompletedTasksWithProfiles, getTeams, getAllProfiles } from "../../utils/supa"
import { createClient } from "../../utils/client"
import TaskFlowchart from "../../components/TaskFlowchart"
import TaskList from "../../components/TaskList"
import { CircularProgress } from "@mui/material"
import { MdInsertChartOutlined, MdList, MdCheckCircleOutline, MdSearch, MdFilterList, MdSort, MdGridView } from "react-icons/md"
import "../../tareas.css"

export default function TareasPage() {
    const [viewMode, setViewMode] = useState("diagrama") // "diagrama" | "lista"
    const [showCompleted, setShowCompleted] = useState(false)
    const [completedLoaded, setCompletedLoaded] = useState(false)
    const [loading, setLoading] = useState(true)
    const [loadingCompleted, setLoadingCompleted] = useState(false)
    const [currentUserId, setCurrentUserId] = useState(null)

    // Shared database state
    const [tasks, setTasks] = useState([])
    const [teams, setTeams] = useState([])
    const [profiles, setProfiles] = useState([])

    // Filtering, Sorting, and Grouping States
    const [searchQuery, setSearchQuery] = useState("")
    const [teamFilter, setTeamFilter] = useState("todos")
    const [priorityFilter, setPriorityFilter] = useState("todos")
    const [statusFilter, setStatusFilter] = useState("todos")
    const [onlyMine, setOnlyMine] = useState(false)
    
    // List-specific states
    const [sortBy, setSortBy] = useState("fecha_creacion") // "prioridad" | "fecha_creacion" | "titulo"
    const [groupBy, setGroupBy] = useState("ninguno") // "ninguno" | "comision" | "prioridad" | "objetivo"

    // Load initial active tasks and metadata
    useEffect(() => {
        async function loadInitialData() {
            setLoading(true)
            try {
                const { data: { session } } = await createClient().auth.getSession()
                if (session?.user?.id) {
                    setCurrentUserId(session.user.id)
                }

                const [teamsRes, profilesRes, tasksRes] = await Promise.all([
                    getTeams(),
                    getAllProfiles(),
                    getActiveTasksWithProfiles()
                ])

                setTeams(teamsRes.teams || [])
                setProfiles(profilesRes.profiles || [])
                setTasks(tasksRes.tasks || [])
            } catch (err) {
                console.error("Error loading initial tasks data:", err)
            } finally {
                setLoading(false)
            }
        }
        loadInitialData()
    }, [])

    // Handle completed tasks lazy loading
    const handleToggleCompleted = useCallback(async (newVal) => {
        setShowCompleted(newVal)
        if (newVal && !completedLoaded) {
            setLoadingCompleted(true)
            try {
                const { tasks: completedTasks } = await getCompletedTasksWithProfiles()
                setTasks(prev => {
                    const existingIds = new Set(prev.map(t => t.id))
                    const filteredNew = (completedTasks || []).filter(t => !existingIds.has(t.id))
                    return [...prev, ...filteredNew]
                })
                setCompletedLoaded(true)
            } catch (err) {
                console.error("Error lazy loading completed tasks:", err)
            } finally {
                setLoadingCompleted(false)
            }
        }
    }, [completedLoaded])

    // Shared handlers
    const handleTaskUpdated = useCallback((updatedTask) => {
        setTasks(prev => {
            const index = prev.findIndex(t => t.id === updatedTask.id)
            if (index > -1) {
                const updatedList = [...prev]
                updatedList[index] = updatedTask
                return updatedList
            }
            return [...prev, updatedTask]
        })
    }, [])

    const handleTaskCreated = useCallback((createdTask) => {
        setTasks(prev => [...prev, createdTask])
    }, [])

    if (loading) {
        return (
            <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100%", padding: 60, background: "var(--surface)" }}>
                <CircularProgress color="primary" />
            </div>
        )
    }

    return (
        <div className="tareas_viewport_container">
            {/* Unified Space Cockpit Control Panel */}
            <div className="tareas_header_cockpit">
                <div className="tareas_header_meta_row">
                    <div className="tareas_header_meta">
                        <h1 className="tareas_header_title">Control de Operaciones</h1>
                        <p className="tareas_header_subtitle">Visualización y gestión telemétrica de misiones y tareas</p>
                    </div>

                    <div className="tareas_header_controls">
                        {/* View Switcher Toggle */}
                        <div className="tareas_toggle_container">
                            <button
                                className={`tareas_toggle_btn ${viewMode === "diagrama" ? "tareas_toggle_btn--active" : ""}`}
                                onClick={() => setViewMode("diagrama")}
                                title="Vista de Diagrama de Flujo"
                            >
                                <MdInsertChartOutlined size={16} />
                                <span>Diagrama</span>
                            </button>
                            <button
                                className={`tareas_toggle_btn ${viewMode === "lista" ? "tareas_toggle_btn--active" : ""}`}
                                onClick={() => setViewMode("lista")}
                                title="Vista de Listado de Tareas"
                            >
                                <MdList size={18} />
                                <span>Lista</span>
                            </button>
                        </div>

                        {/* Show Completed Toggle */}
                        <label className="flowchart_toggle_row tareas_header_completed_toggle" title="Mostrar tareas completadas">
                            <span className="flowchart_toggle_label">
                                <MdCheckCircleOutline size={15} />
                                Completadas
                            </span>
                            <span
                                className={`flowchart_toggle_switch ${showCompleted ? "flowchart_toggle_switch--on" : ""}`}
                                role="switch"
                                aria-checked={showCompleted}
                                onClick={() => handleToggleCompleted(!showCompleted)}
                            >
                                <span className="flowchart_toggle_thumb" />
                            </span>
                            {loadingCompleted && <CircularProgress size={12} style={{ marginLeft: 6, color: "var(--secondary)" }} />}
                        </label>
                    </div>
                </div>

                {/* Subheader: Search & Filtering Cockpit Controls */}
                <div className="tareas_header_filter_bar">
                    {/* Search Field */}
                    <div className="tareas_search_box">
                        <MdSearch className="tareas_search_icon" size={18} />
                        <input
                            type="text"
                            placeholder="Escanear misión..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="tareas_search_input"
                        />
                    </div>

                    {/* Filter Group */}
                    <div className="tareas_filters_group">
                        {/* Team Selector */}
                        <div className="tareas_filter_select_wrapper">
                            <MdFilterList size={14} className="tareas_select_icon" />
                            <select
                                value={teamFilter}
                                onChange={(e) => setTeamFilter(e.target.value)}
                                className="tareas_cockpit_select"
                            >
                                <option value="todos">Todas las comisiones</option>
                                {teams.map(t => (
                                    <option key={t.id} value={t.id}>{t.name}</option>
                                ))}
                            </select>
                        </div>

                        {/* Priority Selector */}
                        <div className="tareas_filter_select_wrapper">
                            <MdFilterList size={14} className="tareas_select_icon" />
                            <select
                                value={priorityFilter}
                                onChange={(e) => setPriorityFilter(e.target.value)}
                                className="tareas_cockpit_select"
                            >
                                <option value="todos">Cualquier prioridad</option>
                                <option value="1">Alta prioridad</option>
                                <option value="2">Media prioridad</option>
                                <option value="3">Baja prioridad</option>
                            </select>
                        </div>

                        {/* Status Selector */}
                        <div className="tareas_filter_select_wrapper">
                            <MdFilterList size={14} className="tareas_select_icon" />
                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                className="tareas_cockpit_select"
                            >
                                <option value="todos">Cualquier estado</option>
                                <option value="pendiente">Pendiente</option>
                                <option value="en_progreso">En progreso</option>
                                {showCompleted && <option value="completado">Completada</option>}
                            </select>
                        </div>

                        {/* My Missions Filter */}
                        <button
                            className={`tareas_my_missions_btn ${onlyMine ? "tareas_my_missions_btn--active" : ""}`}
                            onClick={() => setOnlyMine(prev => !prev)}
                            title="Filtrar mis misiones asignadas"
                        >
                            Mis Misiones
                        </button>
                    </div>

                    {/* List-Specific Controls (Sorting & Grouping) */}
                    {viewMode === "lista" && (
                        <div className="tareas_list_controls_group">
                            {/* Sort Selector */}
                            <div className="tareas_filter_select_wrapper">
                                <MdSort size={14} className="tareas_select_icon" />
                                <select
                                    value={sortBy}
                                    onChange={(e) => setSortBy(e.target.value)}
                                    className="tareas_cockpit_select tareas_cockpit_select--highlight"
                                >
                                    <option value="fecha_creacion">Ordenar: Fecha creación</option>
                                    <option value="prioridad">Ordenar: Prioridad</option>
                                    <option value="titulo">Ordenar: Título</option>
                                </select>
                            </div>

                            {/* Grouping Selector */}
                            <div className="tareas_filter_select_wrapper">
                                <MdGridView size={14} className="tareas_select_icon" />
                                <select
                                    value={groupBy}
                                    onChange={(e) => setGroupBy(e.target.value)}
                                    className="tareas_cockpit_select tareas_cockpit_select--highlight"
                                >
                                    <option value="ninguno">Agrupar: Ninguno</option>
                                    <option value="comision">Agrupar: Comisión</option>
                                    <option value="prioridad">Agrupar: Prioridad</option>
                                    <option value="objetivo">Agrupar: Objetivo Principal</option>
                                </select>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* View Render Area */}
            <div className="tareas_view_content">
                {viewMode === "diagrama" ? (
                    <TaskFlowchart
                        externalTasks={tasks}
                        externalTeams={teams}
                        externalProfiles={profiles}
                        externalShowCompleted={showCompleted}
                        externalOnTaskUpdated={handleTaskUpdated}
                        externalOnTaskCreated={handleTaskCreated}
                    />
                ) : (
                    <TaskList
                        tasks={tasks}
                        teams={teams}
                        profiles={profiles}
                        showCompleted={showCompleted}
                        onTaskUpdated={handleTaskUpdated}
                        onTaskCreated={handleTaskCreated}
                        currentUserId={currentUserId}
                        searchQuery={searchQuery}
                        teamFilter={teamFilter}
                        priorityFilter={priorityFilter}
                        statusFilter={statusFilter}
                        onlyMine={onlyMine}
                        sortBy={sortBy}
                        groupBy={groupBy}
                    />
                )}
            </div>
        </div>
    )
}
