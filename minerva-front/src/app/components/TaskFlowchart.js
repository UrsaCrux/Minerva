"use client"
import { useEffect, useState, useRef, useCallback, useMemo } from "react"
import { getGoalTasks, getPrerequisiteTasks, getTeams, createTask, updateTask, hasPermiso, getAllProfiles, addProfilesToTask, syncTaskProfiles, getTaskProgresos } from "../utils/supa"
import { MdAdd, MdClose, MdVisibility, MdEdit, MdCheckCircleOutline, MdCheckCircle } from "react-icons/md"
import { createClient } from "../utils/client"
import { ReactFlow, applyNodeChanges, applyEdgeChanges, addEdge, Handle, Position, Background, BackgroundVariant } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import '../tareas.css';
import { resolveCollisions } from './resolveCollisions';
import { Button, Dialog, DialogTitle, DialogContent, DialogActions, TextField, MenuItem, Select, FormControl, InputLabel, Chip, OutlinedInput, Box, CircularProgress, Snackbar, Alert } from "@mui/material"
import TaskDetailsDialog from "./TaskDetailsDialog"

// Hardcoded colors for teams mapped to vibrant Celestial Navigator Theme colors
const TEAM_COLORS = {
    1: "#1f18daff", // Primary (Soft Blue/Purple)
    2: "#00bac4ff", // Secondary (Cyan)
    3: "#005e0cff", // Tertiary (Light Purple)
    4: "#dd223eff", // Error (Salmon Red)
    5: "#da6618ff", // On-surface variant (Lavender grey)
    default: "#454564" // Outline variant (Muted default)
}

// Priority color bands
const PRIORITY_COLORS = {
    "1": "#ef4444", // Alta - Red
    "2": "#eab308", // Media - Yellow
    "3": "#2563eb", // Baja - blue
    default: "#cbd5e1" // Sin prioridad - Light gray
}

function getPriorityBorder(priority) {
    const color = PRIORITY_COLORS[String(priority)] || PRIORITY_COLORS.default
    return `10px solid ${color}`
}

function getInitials(name) {
    if (!name) return "?"
    return name.split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2)
}

// Collect unique profiles from assigned_to + tasks_profiles
function getTaskAvatars(task) {
    const map = new Map()
    if (task.assigned_to_profile) {
        const p = task.assigned_to_profile
        map.set(p.id, p)
    }
    if (task.tasks_profiles) {
        task.tasks_profiles.forEach(tp => {
            const p = tp.profiles
            if (p && !map.has(p.id)) map.set(p.id, p)
        })
    }
    return Array.from(map.values())
}

// ── Custom Node Component ──
function TaskNode({ data }) {
    const [hovered, setHovered] = useState(false)
    const [showProgresos, setShowProgresos] = useState(false)
    const [progresos, setProgresos] = useState([])
    const [loadingProgresos, setLoadingProgresos] = useState(false)
    const [showEditModal, setShowEditModal] = useState(false)
    const hoverTimeout = useRef(null)
    const nodeRef = useRef(null)

    const task = data.task
    const avatars = getTaskAvatars(task)
    const MAX_AVATARS = 4
    const isCompleted = task.status === "completado"

    const bgColor = TEAM_COLORS[task.team_id] || TEAM_COLORS.default


    function handleMouseEnter() {
        clearTimeout(hoverTimeout.current)
        setHovered(true)
        // Elevate the React Flow node wrapper so the tooltip renders above sibling nodes
        const wrapper = nodeRef.current?.closest('.react-flow__node')
        if (wrapper) wrapper.style.zIndex = '9999'
    }


    function handleMouseLeave() {
        hoverTimeout.current = setTimeout(() => {
            setHovered(false)
            // Restore default z-index
            const wrapper = nodeRef.current?.closest('.react-flow__node')
            if (wrapper) wrapper.style.zIndex = ''
        }, 200)
    }

    function handleViewDetails(e) {
        e.stopPropagation()
        setHovered(false)
        setShowProgresos(true)
    }

    function handleEdit(e) {
        e.stopPropagation()
        setHovered(false)
        setShowEditModal(true)
    }

    const isSelected = data.selectedTaskId != null && data.selectedTaskId === task.id

    return (
        <>
            <Handle type="target" position={Position.Top} style={{ opacity: 0 }} />
            <div
                ref={nodeRef}
                className={`flowchart_node${isSelected ? ' flowchart_node--selected' : ''}${isCompleted ? ' flowchart_node--completed' : ''}`}
                style={{
                    background: bgColor,
                    borderLeft: getPriorityBorder(task.priority),
                }}
                onMouseEnter={handleMouseEnter}
                onMouseLeave={handleMouseLeave}
            >
                <div className="flowchart_node_title">{task.title}</div>
                {avatars.length > 0 && (
                    <div className="flowchart_node_avatars">
                        {avatars.slice(0, MAX_AVATARS).map(p => (
                            <div key={p.id} className="flowchart_avatar" title={p.full_name || p.username || "Usuario"}>
                                {p.avatar_url ? (
                                    <img src={p.avatar_url} alt={p.full_name || "Avatar"} />
                                ) : (
                                    getInitials(p.full_name || p.username)
                                )}
                            </div>
                        ))}
                        {avatars.length > MAX_AVATARS && (
                            <div className="flowchart_avatar_more">
                                +{avatars.length - MAX_AVATARS}
                            </div>
                        )}
                    </div>
                )}

                {/* Hover Tooltip */}
                {hovered && (
                    <div
                        className={`flowchart_tooltip${isCompleted ? ' flowchart_tooltip--completed' : ''}`}
                        onMouseEnter={handleMouseEnter}
                        onMouseLeave={handleMouseLeave}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {isCompleted && (
                            <div className="flowchart_tooltip_completed_banner">
                                <MdCheckCircle size={13} />
                                <span>Tarea completada</span>
                            </div>
                        )}
                        {data.canEdit && (
                            <button className="flowchart_tooltip_edit_icon" onClick={handleEdit} title="Editar tarea">
                                <MdEdit size={14} />
                            </button>
                        )}
                        <div className="flowchart_tooltip_title">{task.title}</div>
                        {task.description && (
                            <div className="flowchart_tooltip_desc">{task.description}</div>
                        )}

                        {/* Status / Priority / Team badges */}
                        <div className="flowchart_tooltip_badges">
                            {(() => {
                                const sm = STATUS_META[task.status]
                                return sm ? (
                                    <span className="flowchart_tooltip_badge" style={{ color: sm.color, background: sm.bg }}>{sm.label}</span>
                                ) : null
                            })()}
                            {task.priority && PRIORITY_META[String(task.priority)] && (
                                <span className="flowchart_tooltip_badge" style={{ color: PRIORITY_META[String(task.priority)].color, background: PRIORITY_META[String(task.priority)].bg }}>
                                    {PRIORITY_META[String(task.priority)].label} prioridad
                                </span>
                            )}
                            {data.teams?.find(t => t.id === task.team_id)?.name && (
                                <span className="flowchart_tooltip_badge" style={{ color: '#ebb2ff', background: 'rgba(235,178,255,0.12)' }}>
                                    {data.teams.find(t => t.id === task.team_id).name}
                                </span>
                            )}
                        </div>

                        {/* Assigned to */}
                        <div className="flowchart_tooltip_info_row">
                            <span className="flowchart_tooltip_info_label">Asignado a</span>
                            <span className="flowchart_tooltip_info_value">
                                {task.assigned_to_profile
                                    ? (task.assigned_to_profile.full_name || task.assigned_to_profile.username)
                                    : <em style={{ color: 'var(--on-surface-variant)' }}>Sin asignar</em>
                                }
                            </span>
                        </div>

                        <Button variant="outlined" color="primary" className="flowchart_tooltip_tn" style={{ marginTop: 4 }} onClick={handleViewDetails}>
                            Ver Detalles
                        </Button>
                    </div>
                )}
            </div>
            <Handle type="source" position={Position.Bottom} style={{ opacity: 0 }} />

            {/* Task Details Dialog */}
            {showProgresos && (
                <TaskDetailsDialog
                    task={task}
                    onClose={() => setShowProgresos(false)}
                    teams={data.teams || []}
                    onTaskUpdated={data.onTaskUpdated}
                />
            )}

            {/* Edit Task Dialog */}
            {showEditModal && (
                <EditTaskModal
                    task={task}
                    teams={data.teams || []}
                    profiles={data.profiles || []}
                    onClose={() => setShowEditModal(false)}
                    onUpdated={(updatedTask) => {
                        setShowEditModal(false)
                        if (data.onTaskUpdated) data.onTaskUpdated(updatedTask)
                    }}
                />
            )}
        </>
    )
}

// ── Status / Priority display helpers ──
const STATUS_META = {
    pendiente: { label: "Pendiente", color: "#a9a8cc", bg: "rgba(169,168,204,0.12)" },
    en_progreso: { label: "En Progreso", color: "#9fa3ff", bg: "rgba(159,163,255,0.15)" },
    completado: { label: "Completado", color: "#00dbe7", bg: "rgba(0,219,231,0.12)" },
}

const PRIORITY_META = {
    "1": { label: "Alta", color: "#fd6f85", bg: "rgba(253,111,133,0.15)" },
    "2": { label: "Media", color: "#ebb2ff", bg: "rgba(235,178,255,0.12)" },
    "3": { label: "Baja", color: "#9fa3ff", bg: "rgba(159,163,255,0.10)" },
}

// Define nodeTypes outside the component to prevent React re-renders
const nodeTypes = { taskNode: TaskNode }

export default function TaskFlowchart({
    externalTasks,
    externalTeams,
    externalProfiles,
    externalShowCompleted,
    externalOnTaskUpdated,
    externalOnTaskCreated,
    searchQuery = "",
    teamFilter = "todos",
    priorityFilter = "todos",
    statusFilter = "todos",
    onlyMine = false,
    currentUserId
}) {
    const [tasks, setTasks] = useState([])
    const [teams, setTeams] = useState([])
    const [selectedTask, setSelectedTask] = useState(null)
    const [showCreateModal, setShowCreateModal] = useState(false)
    const [loading, setLoading] = useState(false)
    const [canCreateGoal, setCanCreateGoal] = useState(false)
    const [isCreatingGoal, setIsCreatingGoal] = useState(false)
    const [nodes, setNodes] = useState([]);
    const [edges, setEdges] = useState([]);
    const [profiles, setProfiles] = useState([])
    const [showCompleted, setShowCompleted] = useState(false)
    // Track which nodes currently have their children expanded
    const [expandedNodes, setExpandedNodes] = useState(new Set())
    const [toast, setToast] = useState({ open: false, message: "", severity: "success" })

    // Sync external props with local states dynamically
    useEffect(() => {
        if (externalTeams && externalTeams.length > 0) {
            setTeams(externalTeams)
        }
    }, [externalTeams])

    useEffect(() => {
        if (externalProfiles && externalProfiles.length > 0) {
            setProfiles(externalProfiles)
        }
    }, [externalProfiles])

    useEffect(() => {
        if (externalTasks && externalTasks.length > 0) {
            setTasks(externalTasks)
            // Update node tasks in-place to keep them synchronized without resetting positions
            setNodes(nds => {
                const updated = nds.map(n => {
                    const extTask = externalTasks.find(t => t.id.toString() === n.id)
                    if (extTask) {
                        return {
                            ...n,
                            data: { ...n.data, label: extTask.title, task: extTask }
                        }
                    }
                    return n
                })

                // Identify root goals from externalTasks that are not in the graph nodes
                const goals = externalTasks.filter(t => t.desbloquea === null)
                const newNodes = []
                goals.forEach((task, index) => {
                    if (!updated.some(n => n.id === task.id.toString())) {
                        newNodes.push(buildNode(
                            task,
                            { x: (updated.length + newNodes.length) * 250, y: 0 },
                            externalTeams || teams,
                            externalProfiles || profiles
                        ))
                    }
                })

                if (newNodes.length > 0) {
                    return resolveCollisions([...updated, ...newNodes], {
                        maxIterations: Infinity,
                        overlapThreshold: 0.5,
                        margin: 15,
                    })
                }
                return updated
            })
        }
    }, [externalTasks])

    useEffect(() => {
        if (externalShowCompleted !== undefined) {
            setShowCompleted(externalShowCompleted)
        }
    }, [externalShowCompleted])

    // Load initial data or populate from external props
    useEffect(() => {
        if (externalTasks && externalTasks.length > 0) {
            // Build root goals initially from external tasks
            const goals = externalTasks.filter(t => t.desbloquea === null)
            const initialNodes = goals.map((task, index) => buildNode(task, { x: index * 250, y: 0 }, externalTeams || teams, externalProfiles || profiles))
            setNodes(initialNodes)
        } else {
            loadInitialData()
        }
        checkPermissions()
    }, [])

    // Synchronize goals if externalTasks becomes loaded after mounting
    useEffect(() => {
        if (externalTasks && externalTasks.length > 0 && nodes.length === 0) {
            const goals = externalTasks.filter(t => t.desbloquea === null)
            const initialNodes = goals.map((task, index) => buildNode(task, { x: index * 250, y: 0 }, externalTeams || teams, externalProfiles || profiles))
            setNodes(initialNodes)
        }
    }, [externalTasks, nodes.length])

    async function checkPermissions() {
        const has = await hasPermiso(3)
        setCanCreateGoal(has)
        // Propagate edit permission to any nodes already rendered
        setNodes(nds => nds.map(n => ({ ...n, data: { ...n.data, canEdit: has } })))
    }

    const onNodeDragStop = useCallback(() => {
        setNodes((nds) =>
            resolveCollisions(nds, {
                maxIterations: Infinity,
                overlapThreshold: 0.5,
                margin: 15,
            }),
        );
    }, [setNodes]);

    function handleTaskUpdated(updatedTask) {
        // Update the node data in-place so the flowchart reflects the edit
        setNodes(nds => nds.map(n => {
            if (n.id === updatedTask.id.toString()) {
                return {
                    ...n,
                    data: { ...n.data, label: updatedTask.title, task: updatedTask },
                }
            }
            return n
        }))
        setTasks(prev => prev.map(t => t.id === updatedTask.id ? updatedTask : t))
        // Deselect if completing the currently selected task (it will be hidden)
        if (updatedTask.status === "completado") setSelectedTask(null)

        // Propagate updates to external parent state
        if (externalOnTaskUpdated) {
            externalOnTaskUpdated(updatedTask)
        }
    }

    // Keep selectedTaskId and canEdit fresh on every node whenever they change
    useEffect(() => {
        const id = selectedTask?.id ?? null
        setNodes(nds => nds.map(n => ({ ...n, data: { ...n.data, selectedTaskId: id } })))
    }, [selectedTask])

    function buildNode(task, position, teamsData, profilesData, selectedId) {
        return {
            id: task.id.toString(),
            type: 'taskNode',
            position,
            data: {
                label: task.title,
                task,
                teams: teamsData || teams,
                profiles: profilesData || profiles,
                onTaskUpdated: handleTaskUpdated,
                selectedTaskId: selectedId ?? selectedTask?.id ?? null,
                canEdit: canCreateGoal,
            },
        }
    }

    async function loadInitialData() {
        const { teams: loadedTeams } = await getTeams()
        setTeams(loadedTeams)

        const { profiles: loadedProfiles } = await getAllProfiles()
        setProfiles(loadedProfiles)

        const { tasks: goals } = await getGoalTasks()
        setTasks(goals)

        // Map goals to nodes — pass loaded data directly since state hasn't updated yet
        const initialNodes = goals.map((task, index) => buildNode(task, { x: index * 250, y: 0 }, loadedTeams, loadedProfiles))
        setNodes(initialNodes)
    }

    const onNodesChange = useCallback(
        (changes) => setNodes((nodesSnapshot) => {
            const updated = applyNodeChanges(changes, nodesSnapshot);
            // When React Flow finishes measuring new nodes, resolve overlaps
            const hasDimensionChange = changes.some(c => c.type === 'dimensions');
            if (hasDimensionChange) {
                return resolveCollisions(updated, {
                    maxIterations: Infinity,
                    overlapThreshold: 0.5,
                    margin: 15,
                });
            }
            return updated;
        }),
        [],
    );
    const onEdgesChange = useCallback(
        (changes) => setEdges((edgesSnapshot) => applyEdgeChanges(changes, edgesSnapshot)),
        [],
    );
    const onConnect = useCallback(
        (params) => setEdges((edgesSnapshot) => addEdge(params, edgesSnapshot)),
        [],
    );

    // Recursively collect all descendant node IDs reachable from a given node
    // via outgoing edges (source -> target direction used for prereqs).
    function collectDescendants(startId, edgesSnapshot, nodesSnapshot) {
        const visited = new Set()
        const queue = [startId]
        while (queue.length > 0) {
            const current = queue.shift()
            // Edges go source=parent → target=child (prereq)
            edgesSnapshot
                .filter(e => e.source === current)
                .forEach(e => {
                    if (!visited.has(e.target)) {
                        visited.add(e.target)
                        queue.push(e.target)
                    }
                })
        }
        return visited
    }

    const onNodeClick = async (event, node) => {
        const task = node.data.task
        if (!task) return
        const nodeId = task.id.toString()
        setSelectedTask(task)

        // ── COLLAPSE: node is already expanded → remove its subtree ──
        if (expandedNodes.has(nodeId)) {
            setExpandedNodes(prev => {
                const next = new Set(prev)
                next.delete(nodeId)
                return next
            })

            setEdges(eds => {
                // Find all descendants first (using current edges snapshot)
                const descendants = collectDescendants(nodeId, eds, nodes)

                // Remove edges that originate from the collapsed node or any descendant
                const toRemove = new Set([nodeId, ...descendants])
                const filteredEdges = eds.filter(e => !toRemove.has(e.source))

                // Remove descendant nodes and clean up expandedNodes for them
                setNodes(nds => nds.filter(n => !descendants.has(n.id)))
                setExpandedNodes(prev => {
                    const next = new Set(prev)
                    descendants.forEach(id => next.delete(id))
                    return next
                })

                return filteredEdges
            })

            return
        }

        // ── EXPAND: fetch prerequisites and add them ──
        const { tasks: prereqs } = await getPrerequisiteTasks(task.id)
        if (!prereqs || prereqs.length === 0) return

        // Mark this node as expanded
        setExpandedNodes(prev => new Set([...prev, nodeId]))

        setNodes((nds) => {
            const newNodes = []

            // Check which prereqs are already in the graph
            prereqs.forEach((p, idx) => {
                if (nds.find(n => n.id === p.id.toString())) {
                    return
                }

                // Position new nodes BELOW the target
                newNodes.push(buildNode(p, {
                    x: node.position.x + (idx * 220) - ((prereqs.length - 1) * 110),
                    y: node.position.y + 150
                }))
            })
            return [...nds, ...newNodes]
        })

        setEdges((eds) => {
            const newEdges = []
            prereqs.forEach(p => {
                const edgeId = `${p.id}-${task.id}`
                if (!eds.find(e => e.id === edgeId)) {
                    newEdges.push({
                        id: edgeId,
                        source: task.id.toString(),
                        target: p.id.toString(),
                        animated: true
                    })
                }
            })
            return [...eds, ...newEdges]
        })

        // Also update local tasks state for the chart context
        setTasks(prev => {
            const newTasks = [...prev]
            prereqs.forEach(p => {
                if (!newTasks.find(t => t.id === p.id)) newTasks.push(p)
            })
            return newTasks
        })
    }

    // Detect if current user is main assignee or participant
    const isUserTask = useCallback((task) => {
        if (!currentUserId) return false
        if (task.assigned_to === currentUserId) return true
        if (task.tasks_profiles && task.tasks_profiles.some(tp => tp.id_profile === currentUserId)) return true
        return false
    }, [currentUserId])

    const matchesFilters = useCallback((task) => {
        if (!task) return false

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
    }, [showCompleted, searchQuery, teamFilter, priorityFilter, statusFilter, onlyMine, isUserTask])

    // Filter nodes based on showCompleted and all cockpit filters
    const visibleNodes = useMemo(() => {
        return nodes.map(n => {
            const task = n.data?.task
            const matches = matchesFilters(task)
            return {
                ...n,
                hidden: !matches
            }
        })
    }, [nodes, matchesFilters])

    // Hide edges if either source or target node is hidden
    const visibleEdges = useMemo(() => {
        return edges.filter(e => {
            const srcNode = visibleNodes.find(n => n.id === e.source)
            const tgtNode = visibleNodes.find(n => n.id === e.target)
            return srcNode && !srcNode.hidden && tgtNode && !tgtNode.hidden
        })
    }, [edges, visibleNodes])

    function handlePaneClick() {
        setSelectedTask(null)
    }

    return (
        <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
            {/* Graph Container — full height, floating controls inside */}
            <div style={{ flex: 1, overflow: "auto", background: "var(--surface-container-low)", borderRadius: 8, border: "1px solid rgba(69,69,100,0.18)", minHeight: 400, position: "relative" }}>
                <div style={{ width: '100%', height: '100%' }}>
                    <ReactFlow
                        nodes={visibleNodes}
                        edges={visibleEdges}
                        nodeTypes={nodeTypes}
                        nodesConnectable={false}
                        onNodesChange={onNodesChange}
                        onEdgesChange={onEdgesChange}
                        onNodeDragStop={onNodeDragStop}
                        onConnect={onConnect}
                        onNodeClick={onNodeClick}
                        onPaneClick={handlePaneClick}
                        fitView
                        snapToGrid={true}
                        snapGrid={[16, 16]}
                    >
                        <Background variant={BackgroundVariant.Lines} gap={16} color="rgba(156, 156, 205, 0.13)" />
                    </ReactFlow>
                </div>

                {/* ── Floating Action Panel ── */}
                <div className="flowchart_float_panel">
                    <div className="flowchart_float_card">
                        {/* Add Task button */}
                        {canCreateGoal && (
                            <button
                                className="flowchart_float_btn flowchart_float_btn--primary flowchart_float_btn--large"
                                onClick={() => {
                                    setSelectedTask(null)
                                    setIsCreatingGoal(true)
                                    setShowCreateModal(true)
                                }}
                                title="Añadir Tarea"
                            >
                                <MdAdd size={20} />
                                <span>Añadir Tarea</span>
                            </button>
                        )}

                        {/* Add Subtask button — shows selected task name when active */}
                        <button
                            className={`flowchart_float_btn flowchart_float_btn--secondary${!selectedTask ? ' flowchart_float_btn--disabled' : ''}`}
                            onClick={() => selectedTask && setShowCreateModal(true)}
                            disabled={!selectedTask}
                            title={selectedTask ? `Añadir subtarea a "${selectedTask.title}"` : 'Selecciona una tarea primero'}
                        >
                            <MdAdd size={18} />
                            <span className="flowchart_subtask_btn_label">
                                Añadir Subtarea
                                {selectedTask && (
                                    <span className="flowchart_subtask_btn_task">{selectedTask.title}</span>
                                )}
                            </span>
                        </button>

                        {/* Show completed toggle */}
                        <label className="flowchart_toggle_row" title="Mostrar tareas completadas">
                            <span className="flowchart_toggle_label">
                                <MdCheckCircleOutline size={15} />
                                Mostrar completadas
                            </span>
                            <span className={`flowchart_toggle_switch${showCompleted ? ' flowchart_toggle_switch--on' : ''}`}
                                role="switch"
                                aria-checked={showCompleted}
                                onClick={(e) => { e.preventDefault(); setShowCompleted(v => !v) }}
                            >
                                <span className="flowchart_toggle_thumb" />
                            </span>
                        </label>
                    </div>
                </div>

                {/* Create Task Modal */}
                {showCreateModal && (
                    <CreateTaskModal
                        unlockedTask={isCreatingGoal ? null : selectedTask}
                        onClose={() => {
                            setShowCreateModal(false)
                            setIsCreatingGoal(false)
                        }}
                        onCreated={async (newTask) => {
                            setShowCreateModal(false)
                            setIsCreatingGoal(false)
                            setToast({ open: true, message: "Tarea creada exitosamente", severity: "success" })

                            if (isCreatingGoal) {
                                setExpandedNodes(new Set())
                                setEdges([])
                                await loadInitialData()
                                if (externalOnTaskCreated) externalOnTaskCreated(newTask)
                                return
                            }

                            setTasks(prev => [...prev, newTask])
                            const targetNode = nodes.find(n => n.id === selectedTask.id.toString())
                            const targetPos = targetNode ? targetNode.position : { x: 0, y: 0 }
                            setNodes(prev => [...prev, buildNode(newTask, { x: targetPos.x, y: targetPos.y + 150 })])

                            const newEdge = {
                                id: `${newTask.id}-${selectedTask.id}`,
                                source: selectedTask.id.toString(),
                                target: newTask.id.toString(),
                                animated: true
                            }
                            setEdges(prev => [...prev, newEdge])
                            if (externalOnTaskCreated) externalOnTaskCreated(newTask)
                        }}
                        teams={teams}
                        profiles={profiles}
                    />
                )}

                {/* ── Team Color Legend ── */}
                {teams.length > 0 && (
                    <div className="flowchart_legend_panel">
                        <div className="flowchart_legend_card">
                            <div className="flowchart_legend_title">Comisiones</div>
                            {teams.map(t => (
                                <div key={t.id} className="flowchart_legend_item">
                                    <span
                                        className="flowchart_legend_swatch"
                                        style={{ background: TEAM_COLORS[t.id] || TEAM_COLORS.default }}
                                    />
                                    <span className="flowchart_legend_label">{t.name}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                <Snackbar
                    open={toast.open}
                    autoHideDuration={4000}
                    onClose={() => setToast({ ...toast, open: false })}
                    anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
                >
                    <Alert onClose={() => setToast({ ...toast, open: false })} severity={toast.severity} variant="filled" sx={{ width: "100%" }}>
                        {toast.message}
                    </Alert>
                </Snackbar>
            </div>
        </div>
    )
}

function CreateTaskModal({ unlockedTask, onClose, onCreated, teams, profiles }) {
    const [title, setTitle] = useState("")
    const [teamId, setTeamId] = useState("")
    const [assignedTo, setAssignedTo] = useState("")
    const [participantIds, setParticipantIds] = useState([])
    const [priority, setPriority] = useState("")
    const [id_usuario, setIdUsuario] = useState(null)

    useEffect(() => {
        createClient().auth.getSession().then(({ data: { session } }) => {
            if (session?.user?.id) setIdUsuario(session.user.id)
        })
    }, [])

    useEffect(() => {
        if (id_usuario) setAssignedTo(id_usuario)
    }, [id_usuario])

    async function handleSubmit(e) {
        e.preventDefault()

        const { task, error } = await createTask({
            title,
            team_id: teamId || null,
            desbloquea: unlockedTask ? unlockedTask.id : null,
            assigned_to: assignedTo || null,
            created_by: id_usuario,
            status: "pendiente",
            priority: priority === "" ? null : Number(priority)
        })

        if (error) {
            console.error(error)
            if (error.code === "42501") {
                alert("No tienes permitido crear/editar/borrar esta tarea")
            } else {
                alert("Error creando la tarea: " + error.message)
            }
            return
        }

        if (participantIds.length > 0) {
            const { error: profileError } = await addProfilesToTask(task.id, participantIds)
            if (profileError) {
                console.error("Error adding participants:", profileError)
                alert("Tarea creada, pero hubo un error añadiendo participantes.")
            }
        }

        const assignedProfile = assignedTo ? (profiles || []).find(p => p.id === assignedTo) : null
        task.assigned_to_profile = assignedProfile
            ? { id: assignedProfile.id, full_name: assignedProfile.full_name, username: assignedProfile.username, avatar_url: assignedProfile.avatar_url }
            : null
        task.tasks_profiles = participantIds.map(pid => {
            const prof = (profiles || []).find(p => p.id === pid)
            return prof
                ? { id_profile: pid, profiles: { id: prof.id, full_name: prof.full_name, username: prof.username, avatar_url: prof.avatar_url } }
                : { id_profile: pid, profiles: null }
        })

        onCreated(task)
    }

    return (
        <Dialog open={true} onClose={onClose} fullWidth maxWidth="sm">
            <DialogTitle>
                {unlockedTask ? `Nuevo Prerrequisito para "${unlockedTask.title}"` : "Nuevo Objetivo"}
            </DialogTitle>
            <form onSubmit={handleSubmit}>
                <DialogContent style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                    <TextField
                        autoFocus
                        label="Título"
                        type="text"
                        fullWidth
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        required
                    />

                    <FormControl fullWidth>
                        <InputLabel>Prioridad</InputLabel>
                        <Select
                            value={priority}
                            label="Prioridad"
                            onChange={(e) => setPriority(e.target.value)}
                        >
                            <MenuItem value=""><em>Sin prioridad</em></MenuItem>
                            <MenuItem value="1">Alta</MenuItem>
                            <MenuItem value="2">Media</MenuItem>
                            <MenuItem value="3">Baja</MenuItem>
                        </Select>
                    </FormControl>

                    <FormControl fullWidth>
                        <InputLabel>Equipo</InputLabel>
                        <Select
                            value={teamId}
                            label="Equipo"
                            onChange={(e) => setTeamId(e.target.value)}
                        >
                            <MenuItem value=""><em>Sin equipo</em></MenuItem>
                            {teams.map((t) => (
                                <MenuItem key={t.id} value={t.id}>{t.name}</MenuItem>
                            ))}
                        </Select>
                    </FormControl>

                    <FormControl fullWidth>
                        <InputLabel>Asignado a</InputLabel>
                        <Select
                            value={assignedTo}
                            label="Asignado a"
                            onChange={(e) => setAssignedTo(e.target.value)}
                        >
                            <MenuItem value=""><em>Sin asignar</em></MenuItem>
                            {(profiles || []).map((p) => (
                                <MenuItem key={p.id} value={p.id}>{p.full_name || p.username || "Usuario"}</MenuItem>
                            ))}
                        </Select>
                    </FormControl>

                    <FormControl fullWidth>
                        <InputLabel id="participants-label">Participantes</InputLabel>
                        <Select
                            labelId="participants-label"
                            multiple
                            value={participantIds}
                            onChange={(e) => {
                                const { target: { value } } = e
                                setParticipantIds(typeof value === 'string' ? value.split(',') : value)
                            }}
                            input={<OutlinedInput label="Participantes" />}
                            renderValue={(selected) => (
                                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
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

                </DialogContent>
                <DialogActions style={{ padding: 24 }}>
                    <Button onClick={onClose} variant="outlined" color="inherit">Cancelar</Button>
                    <Button type="submit" variant="contained" color="primary">Crear</Button>
                </DialogActions>
            </form>
        </Dialog>
    )
}

function EditTaskModal({ task, teams, profiles, onClose, onUpdated }) {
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
            console.error(error)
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
            console.error("Error syncing participants:", syncError)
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
                                setParticipantIds(typeof value === 'string' ? value.split(',') : value)
                            }}
                            input={<OutlinedInput label="Participantes" />}
                            renderValue={(selected) => (
                                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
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