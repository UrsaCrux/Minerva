"use client"
import { useState, useMemo, useCallback } from "react"
import TaskDetailsDialog from "./TaskDetailsDialog"
import TaskMiniCard from "./TaskMiniCard"
import "../tareas.css"

// Team accent colors matching design system tokens
const TEAM_COLORS = {
    1: "#9fa3ff",
    2: "#00dbe7",
    3: "#ebb2ff",
    4: "#fd6f85",
    5: "#da6618",
    default: "#454564"
}

const PRIORITY_LABELS = {
    "1": "Prioridad Alta",
    "2": "Prioridad Media",
    "3": "Prioridad Baja",
    sin_prioridad: "Sin Prioridad"
}

export default function TaskList({
    tasks = [],
    teams = [],
    profiles = [],
    showCompleted = false,
    onTaskUpdated,
    onTaskDeleted,
    currentUserId,
    searchQuery = "",
    teamFilter = "todos",
    priorityFilter = "todos",
    statusFilter = "todos",
    onlyMine = false,
    sortBy = "fecha_creacion",
    groupBy = "comision"
}) {
    const [selectedTask, setSelectedTask] = useState(null)

    // Detect if current user is assignee or participant
    const isUserTask = useCallback((task) => {
        if (!currentUserId) return false
        if (task.assigned_to === currentUserId) return true
        return task.tasks_profiles?.some(tp => tp.id_profile === currentUserId) ?? false
    }, [currentUserId])

    // Trace task up to its root goal via desbloquea chain
    const getRootGoal = useCallback((task) => {
        if (task.desbloquea === null) return task
        const parent = tasks.find(t => t.id === task.desbloquea)
        return parent ? getRootGoal(parent) : task
    }, [tasks])

    // Filter → Sort → Group pipeline
    const columns = useMemo(() => {
        // 1. Filter
        const filtered = tasks.filter(task => {
            if (!showCompleted && task.status === "completado") return false

            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase()
                const matchTitle = task.title?.toLowerCase().includes(q)
                const matchDesc = task.description?.toLowerCase().includes(q)
                if (!matchTitle && !matchDesc) return false
            }

            if (teamFilter !== "todos" && task.team_id !== Number(teamFilter)) return false
            if (priorityFilter !== "todos" && task.priority !== Number(priorityFilter)) return false
            if (statusFilter !== "todos" && task.status !== statusFilter) return false
            if (onlyMine && !isUserTask(task)) return false

            return true
        })

        // 2. Sort
        filtered.sort((a, b) => {
            if (sortBy === "prioridad") {
                const diff = (a.priority || 99) - (b.priority || 99)
                if (diff !== 0) return diff
            } else if (sortBy === "titulo") {
                return (a.title || "").localeCompare(b.title || "")
            }
            return new Date(b.created_at || 0) - new Date(a.created_at || 0)
        })

        // 3. Group into ordered map
        const map = new Map()

        if (groupBy === "comision") {
            filtered.forEach(task => {
                const key = task.team_id ?? "global"
                const team = teams.find(t => t.id === task.team_id)
                const label = team?.name ?? "Global"
                const accentColor = TEAM_COLORS[task.team_id] ?? TEAM_COLORS.default
                if (!map.has(key)) map.set(key, { id: key, label, accentColor, tasks: [] })
                map.get(key).tasks.push(task)
            })
        } else if (groupBy === "prioridad") {
            const priorityOrder = ["1", "2", "3", "sin_prioridad"]
            priorityOrder.forEach(pKey => {
                map.set(pKey, { id: pKey, label: PRIORITY_LABELS[pKey], accentColor: TEAM_COLORS.default, tasks: [] })
            })
            filtered.forEach(task => {
                const pKey = task.priority ? String(task.priority) : "sin_prioridad"
                map.get(pKey).tasks.push(task)
            })
            // Remove empty priority buckets
            for (const [key, col] of map.entries()) {
                if (col.tasks.length === 0) map.delete(key)
            }
        } else if (groupBy === "objetivo") {
            filtered.forEach(task => {
                const root = getRootGoal(task)
                const key = root.id.toString()
                if (!map.has(key)) {
                    map.set(key, { id: key, label: root.title, accentColor: TEAM_COLORS.default, tasks: [] })
                }
                map.get(key).tasks.push(task)
            })
        }

        // Return only non-empty columns
        return Array.from(map.values()).filter(col => col.tasks.length > 0)
    }, [tasks, teams, showCompleted, searchQuery, teamFilter, priorityFilter, statusFilter, onlyMine, sortBy, groupBy, isUserTask, getRootGoal])

    function handleCardOpen(task) {
        setSelectedTask(task)
    }

    function handleTaskUpdatedLocal(updatedTask) {
        setSelectedTask(null)
        if (onTaskUpdated) onTaskUpdated(updatedTask)
    }

    function handleTaskDeletedLocal(taskId) {
        setSelectedTask(null)
        if (onTaskDeleted) onTaskDeleted(taskId)
    }

    return (
        <div className="task_list_container">
            {columns.length === 0 ? (
                <div className="task_list_empty">
                    No se encontraron misiones con los filtros activos.
                </div>
            ) : (
                <div className="task_list_columns_row">
                    {columns.map(col => (
                        <div key={col.id} className="task_list_column">
                            <div
                                className="task_list_column_header"
                                style={{ "--col-accent": col.accentColor }}
                            >
                                <span className="task_list_column_title">{col.label}</span>
                                <span className="task_list_column_count">{col.tasks.length}</span>
                            </div>
                            <div className="task_list_column_body">
                                {col.tasks.map(task => (
                                    <TaskMiniCard
                                        key={task.id}
                                        task={task}
                                        currentUserId={currentUserId}
                                        onOpen={handleCardOpen}
                                    />
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {selectedTask && (
                <TaskDetailsDialog
                    task={selectedTask}
                    onClose={() => setSelectedTask(null)}
                    teams={teams}
                    profiles={profiles}
                    onTaskUpdated={handleTaskUpdatedLocal}
                    onTaskDeleted={handleTaskDeletedLocal}
                    currentUserId={currentUserId}
                />
            )}
        </div>
    )
}
