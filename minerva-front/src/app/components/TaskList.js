"use client"
import { useState, useMemo, useCallback } from "react"
import { MdCheckCircle, MdCheckCircleOutline, MdPriorityHigh, MdPeople, MdKeyboardArrowDown, MdKeyboardArrowUp } from "react-icons/md"
import TaskDetailsDialog from "./TaskDetailsDialog"
import ProfileAvatar from "./ProfileAvatar"
import "../tareas.css"

// Team Commission colors matching design system tokens
const TEAM_COLORS = {
    1: "#9fa3ff", // Commission 1 (Indigo glow)
    2: "#00dbe7", // Commission 2 (Cyan glow)
    3: "#ebb2ff", // Commission 3 (Purple glow)
    4: "#fd6f85", // Commission 4 (Salmon Red)
    5: "#da6618", // Commission 5 (Orange)
    default: "#454564"
}

// Priority tags meta
const PRIORITY_META = {
    "1": { label: "Alta", color: "#fd6f85", bg: "rgba(253,111,133,0.15)" },
    "2": { label: "Media", color: "#ebb2ff", bg: "rgba(235,178,255,0.12)" },
    "3": { label: "Baja", color: "#9fa3ff", bg: "rgba(159,163,255,0.10)" }
}

const STATUS_META = {
    pendiente: { label: "Pendiente", color: "#a9a8cc", bg: "rgba(169,168,204,0.12)" },
    en_progreso: { label: "En Progreso", color: "#9fa3ff", bg: "rgba(159,163,255,0.15)" },
    completado: { label: "Completado", color: "#00dbe7", bg: "rgba(0,219,231,0.12)" }
}

export default function TaskList({
    tasks = [],
    teams = [],
    profiles = [],
    showCompleted = false,
    onTaskUpdated,
    currentUserId,
    searchQuery = "",
    teamFilter = "todos",
    priorityFilter = "todos",
    statusFilter = "todos",
    onlyMine = false,
    sortBy = "fecha_creacion",
    groupBy = "ninguno"
}) {
    const [selectedTask, setSelectedTask] = useState(null)
    const [collapsedGroups, setCollapsedGroups] = useState({})

    // Recursively find the root Goal / Parent task (for Option C grouping)
    const getRootGoal = useCallback((task) => {
        if (task.desbloquea === null) return task
        const parent = tasks.find(t => t.id === task.desbloquea)
        if (!parent) return task // fallback
        return getRootGoal(parent)
    }, [tasks])

    // Detect if current user is main assignee or participant
    const isUserTask = useCallback((task) => {
        if (!currentUserId) return false
        if (task.assigned_to === currentUserId) return true
        if (task.tasks_profiles && task.tasks_profiles.some(tp => tp.id_profile === currentUserId)) return true
        return false
    }, [currentUserId])

    // Get unique avatars list
    const getTaskAvatarsList = (task) => {
        const map = new Map()
        if (task.assigned_to_profile) {
            const p = task.assigned_to_profile
            map.set(p.id, { ...p, isAssignee: true })
        }
        if (task.tasks_profiles) {
            task.tasks_profiles.forEach(tp => {
                const p = tp.profiles
                if (p && !map.has(p.id)) {
                    map.set(p.id, { ...p, isAssignee: false })
                }
            })
        }
        return Array.from(map.values())
    }

    // Toggle collapsible group state
    const toggleGroup = (groupId) => {
        setCollapsedGroups(prev => ({
            ...prev,
            [groupId]: !prev[groupId]
        }))
    }

    // Process tasks: Filter -> Sort -> Group
    const processedGroups = useMemo(() => {
        // 1. Filtering
        let list = tasks.filter(task => {
            // Completed visibility
            if (!showCompleted && task.status === "completado") return false
            
            // Search query match (title or description)
            if (searchQuery.trim() !== "") {
                const q = searchQuery.toLowerCase()
                const matchTitle = task.title?.toLowerCase().includes(q)
                const matchDesc = task.description?.toLowerCase().includes(q)
                if (!matchTitle && !matchDesc) return false
            }

            // Team filter
            if (teamFilter !== "todos" && task.team_id !== Number(teamFilter)) {
                return false
            }

            // Priority filter
            if (priorityFilter !== "todos" && task.priority !== Number(priorityFilter)) {
                return false
            }

            // Status filter
            if (statusFilter !== "todos" && task.status !== statusFilter) {
                return false
            }

            // Only Mine filter
            if (onlyMine && !isUserTask(task)) {
                return false
            }

            return true
        })

        // 2. Sorting
        list.sort((a, b) => {
            if (sortBy === "prioridad") {
                const prioA = a.priority || 99
                const prioB = b.priority || 99
                if (prioA !== prioB) return prioA - prioB
            } else if (sortBy === "titulo") {
                return (a.title || "").localeCompare(b.title || "")
            }
            // Default Sort: Created At (Newest first)
            const dateA = new Date(a.created_at || 0)
            const dateB = new Date(b.created_at || 0)
            return dateB - dateA
        })

        // 3. Grouping
        const groupsMap = new Map()

        if (groupBy === "ninguno") {
            groupsMap.set("all", { id: "all", title: "Misiones del Sistema", tasksList: list })
        } else if (groupBy === "comision") {
            list.forEach(task => {
                const tId = task.team_id || "global"
                const teamName = teams.find(t => t.id === task.team_id)?.name || "Misiones Globales"
                if (!groupsMap.has(tId)) {
                    groupsMap.set(tId, { id: tId, title: teamName, tasksList: [] })
                }
                groupsMap.get(tId).tasksList.push(task)
            })
        } else if (groupBy === "prioridad") {
            // Initialize in order of high, medium, low, sin prioridad
            groupsMap.set("1", { id: "1", title: "Prioridad Alta", tasksList: [] })
            groupsMap.set("2", { id: "2", title: "Prioridad Media", tasksList: [] })
            groupsMap.set("3", { id: "3", title: "Prioridad Baja", tasksList: [] })
            groupsMap.set("sin_prioridad", { id: "sin_prioridad", title: "Sin Prioridad", tasksList: [] })

            list.forEach(task => {
                const pKey = task.priority ? String(task.priority) : "sin_prioridad"
                groupsMap.get(pKey).tasksList.push(task)
            })

            // Remove empty priority sections
            for (const [key, val] of groupsMap.entries()) {
                if (val.tasksList.length === 0) groupsMap.delete(key)
            }
        } else if (groupBy === "objetivo") {
            list.forEach(task => {
                const root = getRootGoal(task)
                const gId = root.id.toString()
                const gTitle = `Objetivo: ${root.title}`
                if (!groupsMap.has(gId)) {
                    groupsMap.set(gId, { id: gId, title: gTitle, tasksList: [] })
                }
                groupsMap.get(gId).tasksList.push(task)
            })
        }

        return Array.from(groupsMap.values())
    }, [tasks, teams, showCompleted, searchQuery, teamFilter, priorityFilter, statusFilter, onlyMine, sortBy, groupBy, getRootGoal, isUserTask])

    return (
        <div className="task_list_container">
            <div className="task_list_wrapper">
                {processedGroups.length === 0 ? (
                    <div className="task_list_empty" style={{ background: "var(--surface-container-low)" }}>
                        No se encontraron misiones telemétricas con los filtros activos.
                    </div>
                ) : (
                    processedGroups.map(group => {
                        const isCollapsed = !!collapsedGroups[group.id]
                        const showHeader = groupBy !== "ninguno"

                        return (
                            <div key={group.id} className="task_list_group_section">
                                {/* Group Header Panel */}
                                {showHeader && (
                                    <div
                                        className="task_list_group_header"
                                        onClick={() => toggleGroup(group.id)}
                                        title="Clic para colapsar/expandir sección"
                                    >
                                        <h3 className="task_list_group_title">
                                            {group.title}
                                            <span className="task_list_group_count">({group.tasksList.length})</span>
                                        </h3>
                                        <button className="task_list_group_collapse_btn">
                                            {isCollapsed ? <MdKeyboardArrowDown size={20} /> : <MdKeyboardArrowUp size={20} />}
                                        </button>
                                    </div>
                                )}

                                {/* Table layout inside group */}
                                {!isCollapsed && (
                                    <div className="task_list_table_responsive">
                                        <table className="task_list_table">
                                            <thead>
                                                <tr>
                                                    <th style={{ width: "40%" }}>Misión / Tarea</th>
                                                    <th style={{ width: "12%" }}>Estado</th>
                                                    <th style={{ width: "12%" }}>Prioridad</th>
                                                    <th style={{ width: "16%" }}>Comisión</th>
                                                    <th style={{ width: "20%" }}>Personal Asignado</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {group.tasksList.length === 0 ? (
                                                    <tr>
                                                        <td colSpan="5" className="task_list_empty">
                                                            No hay tareas asignadas en esta sección.
                                                        </td>
                                                    </tr>
                                                ) : (
                                                    group.tasksList.map((task, idx) => {
                                                        const isCompleted = task.status === "completado"
                                                        const isMine = isUserTask(task)
                                                        const team = teams.find(t => t.id === task.team_id)
                                                        const priority = PRIORITY_META[String(task.priority)]
                                                        const status = STATUS_META[task.status]
                                                        const avatars = getTaskAvatarsList(task)

                                                        return (
                                                            <tr
                                                                key={task.id}
                                                                className={`task_list_row ${idx % 2 === 0 ? 'task_list_row--even' : 'task_list_row--odd'} ${isCompleted ? 'task_list_row--completed' : ''} ${isMine ? 'task_list_row--mine' : ''}`}
                                                                onClick={() => setSelectedTask(task)}
                                                            >
                                                                {/* Task Title */}
                                                                <td className="task_list_cell_title">
                                                                    {isMine && (
                                                                        <span className="task_mine_badge" title="Tú estás asignado a esta misión">
                                                                            Mi Misión
                                                                        </span>
                                                                    )}
                                                                    <span className="task_title_text">{task.title}</span>
                                                                </td>

                                                                {/* Status */}
                                                                <td>
                                                                    {status && (
                                                                        <span
                                                                            className="task_telemetry_chip"
                                                                            style={{ color: status.color, backgroundColor: status.bg }}
                                                                        >
                                                                            {status.label}
                                                                        </span>
                                                                    )}
                                                                </td>

                                                                {/* Priority */}
                                                                <td>
                                                                    {priority ? (
                                                                        <span
                                                                            className="task_telemetry_chip"
                                                                            style={{ color: priority.color, backgroundColor: priority.bg }}
                                                                        >
                                                                            {priority.label}
                                                                        </span>
                                                                    ) : (
                                                                        <span className="task_telemetry_chip task_telemetry_chip--muted">
                                                                            Sin prioridad
                                                                        </span>
                                                                    )}
                                                                </td>

                                                                {/* Commission / Team */}
                                                                <td>
                                                                    {team ? (
                                                                        <span
                                                                            className="task_commission_chip"
                                                                            style={{
                                                                                borderColor: TEAM_COLORS[team.id] || TEAM_COLORS.default,
                                                                                color: TEAM_COLORS[team.id] || TEAM_COLORS.default
                                                                            }}
                                                                        >
                                                                            {team.name}
                                                                        </span>
                                                                    ) : (
                                                                        <span className="task_commission_chip task_commission_chip--global">
                                                                            Global
                                                                        </span>
                                                                    )}
                                                                </td>

                                                                {/* Assignees & Participants */}
                                                                <td>
                                                                    <div className="task_list_avatars_group">
                                                                        {avatars.length === 0 ? (
                                                                            <em style={{ color: "var(--on-surface-variant)", fontSize: "0.8rem" }}>Sin asignar</em>
                                                                        ) : (
                                                                            avatars.slice(0, 4).map(p => (
                                                                                <div
                                                                                    key={p.id}
                                                                                    className={`task_list_avatar_wrap ${p.isAssignee ? 'task_list_avatar_wrap--leader' : ''}`}
                                                                                    title={`${p.full_name || p.username} (${p.isAssignee ? 'Responsable' : 'Participante'})`}
                                                                                >
                                                                                    <ProfileAvatar profile={p} size={28} />
                                                                                </div>
                                                                            ))
                                                                        )}
                                                                        {avatars.length > 4 && (
                                                                            <div className="task_list_avatar_more">
                                                                                +{avatars.length - 4}
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        )
                                                    })
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        )
                    })
                )}
            </div>

            {/* Task Details Dialog Integration */}
            {selectedTask && (
                <TaskDetailsDialog
                    task={selectedTask}
                    onClose={() => setSelectedTask(null)}
                    teams={teams}
                    onTaskUpdated={(updatedTask) => {
                        setSelectedTask(null)
                        if (onTaskUpdated) onTaskUpdated(updatedTask)
                    }}
                />
            )}
        </div>
    )
}
