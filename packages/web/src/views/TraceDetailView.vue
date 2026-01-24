<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import mermaid from 'mermaid'
import svgPanZoom from 'svg-pan-zoom'
import { 
  ArrowLeft, 
  List, 
  Plus, 
  Minus, 
  Maximize,
  X,
  Box,
  Bot,
  Wrench
} from 'lucide-vue-next'

const route = useRoute()
const runId = route.params.id as string
const currentTrace = ref<any>(null)
const loading = ref(true)
const sidebarVisible = ref(false)
const detailsPanelVisible = ref(false)
const selectedNode = ref<any>(null)

let panZoomInstance: any = null

const fetchTrace = async () => {
    try {
        const res = await fetch(`/api/monitor/trace-data/${runId}`)
        const json = await res.json()
        if (json.status === 'success') {
            currentTrace.value = json.data
            await renderGraph(json.data)
        }
    } catch (e) {
        console.error(e)
    } finally {
        loading.value = false
    }
}

const renderGraph = async (rootSpan: any) => {
    mermaid.initialize({ startOnLoad: false, theme: 'dark', securityLevel: 'loose' })
    
    let mermaidCode = 'graph TD\n'
    let styleCode = ''
    
    // Assign global callback to window for Mermaid clicks
    ;(window as any).handleNodeClick = (id: string) => {
        selectNode(id)
    }

    const traverse = (span: any, parentId: string | null) => {
        const nodeId = span.id.replace(/[^a-zA-Z0-9]/g, '_')
        
        // Label formatting
        let label = span.name.replace(/"/g, "'")
        if (label.length > 20) label = label.slice(0, 18) + '..'
        label += `\\n${span.duration || '?'}ms`

        let shapeStart = '[', shapeEnd = ']'
        if (span.type.includes('llm')) { shapeStart = '{{'; shapeEnd = '}}' }
        if (span.type.includes('tool')) { shapeStart = '(('; shapeEnd = '))' }

        mermaidCode += `  ${nodeId}${shapeStart}"${label}"${shapeEnd}\n`
        mermaidCode += `  click ${nodeId} call handleNodeClick("${span.id}")\n`

        // Styling
        if (span.status === 'error') styleCode += `  style ${nodeId} stroke:#f85149,stroke-width:2px\n`
        else if (span.type.includes('llm')) styleCode += `  style ${nodeId} stroke:#d29922\n`
        else if (span.type.includes('tool')) styleCode += `  style ${nodeId} stroke:#3fb950\n`
        else styleCode += `  style ${nodeId} stroke:#58a6ff\n` // Default blue

        if (parentId) {
            const parentNodeId = parentId.replace(/[^a-zA-Z0-9]/g, '_')
            mermaidCode += `  ${parentNodeId} --> ${nodeId}\n`
        }

        if (span.children) {
            span.children.forEach((child: any) => traverse(child, span.id))
        }
    }

    traverse(rootSpan, null)
    mermaidCode += styleCode

    const element = document.getElementById('graphContainer')
    if (element) {
        const { svg } = await mermaid.render('mermaidSvg', mermaidCode)
        element.innerHTML = svg
        
        const svgEl = element.querySelector('svg')
        if (svgEl) {
            svgEl.style.width = '100%'
            svgEl.style.height = '100%'
            panZoomInstance = svgPanZoom(svgEl as SVGElement, {
                zoomEnabled: true,
                controlIconsEnabled: false,
                fit: true,
                center: true,
                minZoom: 0.1,
                maxZoom: 10
            })
        }
    }
}

const findSpan = (node: any, id: string): any => {
    if (node.id === id) return node
    if (node.children) {
        for (const child of node.children) {
            const found = findSpan(child, id)
            if (found) return found
        }
    }
    return null
}

const selectNode = (id: string) => {
    const span = findSpan(currentTrace.value, id)
    if (span) {
        selectedNode.value = span
        detailsPanelVisible.value = true
    }
}

const zoomIn = () => panZoomInstance?.zoomIn()
const zoomOut = () => panZoomInstance?.zoomOut()
const resetZoom = () => panZoomInstance?.resetZoom()

onMounted(() => {
    fetchTrace()
})
</script>

<template>
  <div class="trace-detail-view">
    <!-- Top Bar -->
    <div class="top-bar">
      <button class="btn-icon" @click="sidebarVisible = !sidebarVisible" title="Toggle List">
        <List size="20" />
      </button>
      
      <div class="header-glass">
        <router-link to="/monitor" class="back-link">
          <ArrowLeft size="16" /> Back
        </router-link>
        <span class="divider">|</span>
        <span class="run-id">Trace: {{ runId.slice(0, 8) }}</span>
      </div>
      
      <div style="width:40px"></div>
    </div>

    <!-- Main Graph -->
    <div id="graphContainer"></div>

    <!-- Controls -->
    <div class="controls">
      <button class="btn-icon" @click="zoomIn"><Plus size="20" /></button>
      <button class="btn-icon" @click="zoomOut"><Minus size="20" /></button>
      <button class="btn-icon" @click="resetZoom"><Maximize size="20" /></button>
    </div>

    <!-- Sidebar (Tree) -->
    <aside class="sidebar" :class="{ visible: sidebarVisible }">
        <div class="panel-header">Execution Trace</div>
        <div class="sidebar-content">
            <!-- Simple recursive list for sidebar -->
            <div class="tree-list">
                <!-- Helper to flatten tree rendering for sidebar or just use simple indentation -->
                 <div v-if="currentTrace" class="trace-tree-root">
                     <!-- We can re-use a simplified tree component or custom render -->
                     <div 
                        v-for="item in flatten(currentTrace)" 
                        :key="item.node.id"
                        class="tree-item"
                        :class="{ active: selectedNode?.id === item.node.id }"
                        :style="{ paddingLeft: (16 + item.level * 12) + 'px' }"
                        @click="selectNode(item.node.id)"
                     >
                        <component 
                            :is="item.node.type.includes('llm') ? Bot : item.node.type.includes('tool') ? Wrench : Box" 
                            size="14" 
                            class="node-icon"
                        />
                        <div class="node-info">
                            <div class="name">{{ item.node.name }}</div>
                            <div class="meta">
                                <span>{{ item.node.type }}</span>
                                <span>{{ item.node.duration }}ms</span>
                            </div>
                        </div>
                     </div>
                 </div>
            </div>
        </div>
    </aside>

    <!-- Details Panel -->
    <transition name="slide-up">
        <div v-if="detailsPanelVisible && selectedNode" class="details-panel">
            <div class="panel-header">
                <span class="title">{{ selectedNode.name }} ({{ selectedNode.type }})</span>
                <button class="close-btn" @click="detailsPanelVisible = false">
                    <X size="18" />
                </button>
            </div>
            <div class="panel-content">
                <div class="metrics-grid">
                    <div class="metric">
                        <label>Duration</label>
                        <div>{{ selectedNode.duration }}ms</div>
                    </div>
                    <div class="metric">
                        <label>Status</label>
                        <div :class="selectedNode.status === 'error' ? 'text-red' : 'text-green'">
                            {{ selectedNode.status || 'success' }}
                        </div>
                    </div>
                    <div class="metric">
                        <label>Start Time</label>
                        <div>{{ new Date(selectedNode.startTime).toLocaleTimeString() }}</div>
                    </div>
                    <div v-if="selectedNode.tokenUsage" class="metric">
                        <label>Tokens</label>
                        <div>{{ selectedNode.tokenUsage.totalTokens }}</div>
                    </div>
                </div>
                
                <div v-if="selectedNode.error" class="error-box">
                    {{ selectedNode.error }}
                </div>

                <div class="section-title">Input</div>
                <pre>{{ JSON.stringify(selectedNode.input, null, 2) }}</pre>

                <div class="section-title">Output</div>
                <pre>{{ JSON.stringify(selectedNode.output, null, 2) }}</pre>
            </div>
        </div>
    </transition>

  </div>
</template>

<script lang="ts">
// Helper to flatten tree for sidebar list
function flatten(node: any, level = 0, res: any[] = []) {
    res.push({ node, level })
    if (node.children) {
        node.children.forEach((child: any) => flatten(child, level + 1, res))
    }
    return res
}
</script>

<style scoped>
.trace-detail-view {
    height: 100vh;
    width: 100vw;
    background: #0d1117; /* Dark bg */
    position: relative;
    overflow: hidden;
    color: #c9d1d9;
}

#graphContainer {
    width: 100%;
    height: 100%;
    background-image: radial-gradient(#30363d 1px, transparent 1px);
    background-size: 20px 20px;
}

/* UI Overlays */
.top-bar {
    position: absolute;
    top: 20px;
    left: 20px;
    right: 20px;
    display: flex;
    justify-content: space-between;
    pointer-events: none;
    z-index: 10;
}

.top-bar > * { pointer-events: auto; }

.header-glass {
    background: rgba(22, 27, 34, 0.8);
    backdrop-filter: blur(12px);
    border: 1px solid #30363d;
    padding: 8px 16px;
    border-radius: 99px;
    display: flex;
    align-items: center;
    gap: 12px;
}

.back-link {
    color: #8b949e;
    text-decoration: none;
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 14px;
}
.back-link:hover { color: #fff; }

.run-id {
    font-family: monospace;
    color: #58a6ff;
}

.btn-icon {
    width: 40px;
    height: 40px;
    border-radius: 8px;
    background: rgba(22, 27, 34, 0.9);
    border: 1px solid #30363d;
    color: #c9d1d9;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
}
.btn-icon:hover { background: #30363d; }

.controls {
    position: absolute;
    bottom: 24px;
    right: 24px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    z-index: 10;
}

/* Sidebar */
.sidebar {
    position: absolute;
    top: 80px;
    left: 20px;
    bottom: 24px;
    width: 300px;
    background: rgba(22, 27, 34, 0.95);
    backdrop-filter: blur(12px);
    border: 1px solid #30363d;
    border-radius: 12px;
    transform: translateX(-350px);
    transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    z-index: 20;
    display: flex;
    flex-direction: column;
}
.sidebar.visible { transform: translateX(0); }

.panel-header {
    padding: 12px 16px;
    border-bottom: 1px solid #30363d;
    font-weight: 600;
    display: flex;
    justify-content: space-between;
    align-items: center;
}

.sidebar-content { flex: 1; overflow-y: auto; }

.tree-item {
    padding: 8px 12px;
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    border-bottom: 1px solid rgba(48, 54, 61, 0.3);
}
.tree-item:hover { background: rgba(56, 139, 253, 0.1); }
.tree-item.active { background: rgba(56, 139, 253, 0.2); border-left: 3px solid #58a6ff; }

.node-info { flex: 1; overflow: hidden; }
.node-info .name { font-size: 13px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.node-info .meta { font-size: 11px; color: #8b949e; display: flex; justify-content: space-between; }

/* Details Panel */
.details-panel {
    position: absolute;
    bottom: 24px;
    left: 50%;
    transform: translateX(-50%);
    width: 600px;
    max-width: 90%;
    height: 400px;
    background: rgba(22, 27, 34, 0.95);
    backdrop-filter: blur(12px);
    border: 1px solid #30363d;
    border-radius: 12px;
    z-index: 20;
    display: flex;
    flex-direction: column;
    box-shadow: 0 -10px 40px rgba(0,0,0,0.5);
}

.slide-up-enter-active, .slide-up-leave-active { transition: transform 0.3s, opacity 0.3s; }
.slide-up-enter-from, .slide-up-leave-to { transform: translateX(-50%) translateY(110%); opacity: 0; }

.panel-content { flex: 1; overflow-y: auto; padding: 16px; }

.metrics-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 16px;
    margin-bottom: 16px;
}
.metric label { font-size: 11px; color: #8b949e; text-transform: uppercase; }
.metric div { font-size: 14px; font-weight: 600; margin-top: 4px; }

.text-red { color: #f85149; }
.text-green { color: #3fb950; }

.error-box {
    background: rgba(248, 81, 73, 0.1);
    border: 1px solid #f85149;
    color: #f85149;
    padding: 12px;
    border-radius: 6px;
    margin-bottom: 16px;
    font-size: 13px;
}

.section-title {
    font-size: 12px;
    font-weight: 600;
    color: #58a6ff;
    margin-top: 16px;
    margin-bottom: 8px;
    text-transform: uppercase;
}

pre {
    background: #000;
    padding: 12px;
    border-radius: 6px;
    font-family: 'SF Mono', monospace;
    font-size: 12px;
    overflow-x: auto;
    border: 1px solid #30363d;
    max-height: 200px;
}

.close-btn {
    background: none;
    border: none;
    color: #8b949e;
    cursor: pointer;
}
.close-btn:hover { color: #fff; }
</style>
