"use client"

// Shared card for a single task — used in dashboard AssignedTasksCol and TaskList columns.
// roleLabel: explicit role string ("Responsable" | "Participante") or null (badge hidden).
// If roleLabel is null and currentUserId matches, role is auto-derived.
export default function TaskMiniCard({ task, roleLabel, currentUserId, onOpen }) {
    const derivedRole = deriveRole(task, roleLabel, currentUserId)
    const dueDateText = formatDueDate(task.due_date)

    return (
        <div className={`task_mini_card ${derivedRole ? "task_mini_card--mine" : ""}`}>
            <div className="task_mini_header">
                <span className="task_mini_title">{task.title}</span>
                {derivedRole && (
                    <span className={`task_status_badge ${derivedRole === "Responsable" ? "en_progreso" : "completado"}`}>
                        {derivedRole}
                    </span>
                )}
            </div>
            <div className="db_task_footer" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12 }}>
                <div className="task_mini_date">{dueDateText}</div>
                <button
                    className="profile_popup_trigger"
                    style={{ background: "transparent", padding: "4px 8px", fontSize: "0.8rem" }}
                    onClick={() => onOpen(task)}
                >
                    Ver detalles
                </button>
            </div>
        </div>
    )
}

function deriveRole(task, roleLabel, currentUserId) {
    // Explicit label takes priority (used by AssignedTasksCol)
    if (roleLabel !== undefined) return roleLabel

    if (!currentUserId) return null
    if (task.assigned_to === currentUserId) return "Responsable"
    if (task.tasks_profiles?.some(tp => tp.id_profile === currentUserId)) return "Participante"
    return null
}

function formatDueDate(due_date) {
    if (!due_date) return "Sin fecha"
    return `Vence: ${new Date(due_date + "T00:00:00").toLocaleDateString()}`
}
