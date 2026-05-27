"use client"
import { useState, useEffect } from "react"
import TaskDetailsDialog from "./TaskDetailsDialog"
import TaskMiniCard from "./TaskMiniCard"
import { getMyTasks, getAllProfiles } from "../utils/supa"

export default function AssignedTasksCol({ userId, teams }) {
    const [tasks, setTasks] = useState([])
    const [profiles, setProfiles] = useState([])
    const [loading, setLoading] = useState(true)
    const [selectedTask, setSelectedTask] = useState(null)

    useEffect(() => {
        if (!userId) return
        async function loadTasks() {
            setLoading(true)
            const [{ tasks, error }, { profiles }] = await Promise.all([
                getMyTasks(userId),
                getAllProfiles(),
            ])
            if (!error) setTasks(tasks || [])
            setProfiles(profiles || [])
            setLoading(false)
        }
        loadTasks()
    }, [userId])

    function handleTaskUpdated(updatedTask) {
        setTasks(prev => prev.map(t => t.id === updatedTask.id ? updatedTask : t))
        setSelectedTask(null)
    }

    function handleTaskDeleted(taskId) {
        setTasks(prev => prev.filter(t => t.id !== taskId))
        setSelectedTask(null)
    }

    const activeTasks = tasks.filter(t => t.status !== "completado")

    return (
        <div className="home_card db_col_assigned">
            <h2 className="db_card_title" style={{ marginBottom: 12 }}>Tus Asignaciones</h2>
            <div className="db_tasks_list">
                {loading ? (
                    <p style={{ color: "var(--on-surface-variant)", fontSize: "0.9rem" }}>Cargando tareas...</p>
                ) : activeTasks.length === 0 ? (
                    <p style={{ color: "var(--on-surface-variant)", fontSize: "0.9rem" }}>No tienes trabajos asignados.</p>
                ) : (
                    activeTasks.map(task => (
                        <TaskMiniCard
                            key={task.id}
                            task={task}
                            roleLabel={task.assigned_to === userId ? "Responsable" : "Participante"}
                            onOpen={setSelectedTask}
                        />
                    ))
                )}
            </div>

            {selectedTask && (
                <TaskDetailsDialog
                    task={selectedTask}
                    onClose={() => setSelectedTask(null)}
                    teams={teams}
                    profiles={profiles}
                    userId={userId}
                    onTaskUpdated={handleTaskUpdated}
                    onTaskDeleted={handleTaskDeleted}
                />
            )}
        </div>
    )
}
