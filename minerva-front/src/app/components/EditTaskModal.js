"use client"
import { useState, useEffect } from "react"
import { updateTask, syncTaskProfiles } from "../utils/supa"
import { createClient } from "../utils/client"
import { Button, Dialog, DialogTitle, DialogContent, DialogActions, TextField, MenuItem, Select, FormControl, InputLabel, Chip, OutlinedInput, Box } from "@mui/material"

export default function EditTaskModal({ task, teams, profiles, onClose, onUpdated }) {
    const [title, setTitle] = useState(task.title || "")
    const [description, setDescription] = useState(task.description || "")
    const [status, setStatus] = useState(task.status || "pendiente")
    const [priority, setPriority] = useState(task.priority ?? "")
    const [teamId, setTeamId] = useState(task.team_id ?? "")
    const [assignedTo, setAssignedTo] = useState(task.assigned_to || "")
    const [dueDate, setDueDate] = useState(task.due_date || "")
    const [participantIds, setParticipantIds] = useState(
        (task.tasks_profiles || []).map(tp => tp.id_profile)
    )
    const [saving, setSaving] = useState(false)
    const [id_usuario, setIdUsuario] = useState(null)

    useEffect(() => {
        createClient().auth.getSession().then(({ data: { session } }) => {
            if (session?.user?.id) setIdUsuario(session.user.id)
        })
    }, [])

    async function handleSubmit(e) {
        e.preventDefault()
        setSaving(true)

        const { task: updated, error } = await updateTask(task.id, {
            title,
            description: description || null,
            status,
            priority: priority === "" ? null : Number(priority),
            team_id: teamId || null,
            assigned_to: assignedTo || null,
            due_date: dueDate || null,
            last_edited_by: id_usuario,
            updated_at: new Date().toISOString(),
        })

        if (error) {
            setSaving(false)
            console.error("Error updating task:", task.id, error)
            if (error.code === "42501") {
                alert("No tienes permitido editar esta tarea.")
            } else {
                alert("Error actualizando la tarea: " + error.message)
            }
            return
        }

        if (!updated) {
            setSaving(false)
            alert("No tienes permitido editar esta tarea.")
            return
        }

        const { error: syncError } = await syncTaskProfiles(task.id, participantIds)
        if (syncError) {
            console.error("Error syncing participants:", task.id, syncError)
            alert("Tarea actualizada, pero hubo un error actualizando participantes.")
        }

        updated.tasks_profiles = participantIds.map(pid => {
            const prof = (profiles || []).find(p => p.id === pid)
            return prof
                ? { id_profile: pid, profiles: { id: prof.id, full_name: prof.full_name, username: prof.username, avatar_url: prof.avatar_url } }
                : { id_profile: pid, profiles: null }
        })

        setSaving(false)
        onUpdated(updated)
    }

    return (
        <Dialog open={true} onClose={onClose} fullWidth maxWidth="sm">
            <DialogTitle>Editar Tarea</DialogTitle>
            <form onSubmit={handleSubmit}>
                <DialogContent style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                    <TextField
                        autoFocus
                        label="Título"
                        fullWidth
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        required
                    />
                    <TextField
                        label="Descripción"
                        fullWidth
                        multiline
                        minRows={2}
                        maxRows={5}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                    />
                    <FormControl fullWidth>
                        <InputLabel>Estado</InputLabel>
                        <Select value={status} label="Estado" onChange={(e) => setStatus(e.target.value)}>
                            <MenuItem value="pendiente">Pendiente</MenuItem>
                            <MenuItem value="en_progreso">En Progreso</MenuItem>
                            <MenuItem value="completado">Completado</MenuItem>
                        </Select>
                    </FormControl>
                    <FormControl fullWidth>
                        <InputLabel>Prioridad</InputLabel>
                        <Select value={priority} label="Prioridad" onChange={(e) => setPriority(e.target.value)}>
                            <MenuItem value=""><em>Sin prioridad</em></MenuItem>
                            <MenuItem value={1}>Alta</MenuItem>
                            <MenuItem value={2}>Media</MenuItem>
                            <MenuItem value={3}>Baja</MenuItem>
                        </Select>
                    </FormControl>
                    <FormControl fullWidth>
                        <InputLabel>Equipo</InputLabel>
                        <Select value={teamId} label="Equipo" onChange={(e) => setTeamId(e.target.value)}>
                            <MenuItem value=""><em>Sin equipo</em></MenuItem>
                            {teams.map((t) => (
                                <MenuItem key={t.id} value={t.id}>{t.name}</MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                    <FormControl fullWidth>
                        <InputLabel>Asignado a</InputLabel>
                        <Select value={assignedTo} label="Asignado a" onChange={(e) => setAssignedTo(e.target.value)}>
                            <MenuItem value=""><em>Sin asignar</em></MenuItem>
                            {(profiles || []).map((p) => (
                                <MenuItem key={p.id} value={p.id}>{p.full_name || p.username || "Usuario"}</MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                    <FormControl fullWidth>
                        <InputLabel id="edit-participants-label">Participantes</InputLabel>
                        <Select
                            labelId="edit-participants-label"
                            multiple
                            value={participantIds}
                            onChange={(e) => {
                                const { target: { value } } = e
                                setParticipantIds(typeof value === "string" ? value.split(",") : value)
                            }}
                            input={<OutlinedInput label="Participantes" />}
                            renderValue={(selected) => (
                                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
                                    {selected.map((value) => {
                                        const profile = (profiles || []).find(p => p.id === value)
                                        return (
                                            <Chip key={value} label={profile?.full_name || profile?.username || "Usuario"} />
                                        )
                                    })}
                                </Box>
                            )}
                            MenuProps={{ PaperProps: { style: { maxHeight: 224, width: 250 } } }}
                        >
                            {(profiles || []).map((p) => (
                                <MenuItem key={p.id} value={p.id}>
                                    {p.full_name || p.username || "Usuario"}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                    <TextField
                        label="Fecha límite"
                        type="date"
                        fullWidth
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                        slotProps={{ inputLabel: { shrink: true } }}
                    />
                </DialogContent>
                <DialogActions style={{ padding: 24 }}>
                    <Button onClick={onClose} variant="outlined" color="inherit" disabled={saving}>Cancelar</Button>
                    <Button type="submit" variant="contained" color="primary" disabled={saving}>
                        {saving ? "Guardando..." : "Guardar"}
                    </Button>
                </DialogActions>
            </form>
        </Dialog>
    )
}
