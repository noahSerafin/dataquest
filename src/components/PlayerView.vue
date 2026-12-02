<script setup lang="ts">
    import { computed, ref, watch, nextTick, onMounted, onUnmounted } from "vue";
    import type { Player } from "../Player";
    import type { PieceBlueprint } from "../types";
    import { Item } from "../Items";
    import { Admin } from "../AdminPrograms";
    import ItemView from "./ItemView.vue";
    import BlueprintView from "./BlueprintView.vue";
    import { playSoundFx, preloadSound, getSpriteStyle } from "../helperFunctions";
    import selectSoundUrl from "../../sfx/select.ogg";
    import cashOutSoundUrl from "../../sfx/cash.ogg";

    // Drag state
    const isDragging = ref(false);
    const dragState = ref({ x: 0, y: 0, startX: 0, startY: 0 }); //move left on desktop widths

    function startDrag(e: MouseEvent | TouchEvent) {
        const target = e.target as HTMLElement;
        if (target.tagName.toLowerCase() === 'button') return;
        
        e.stopPropagation();
        
        isDragging.value = true;
        
        let clientX, clientY;
        if (window.TouchEvent && e instanceof TouchEvent) {
            clientX = e.touches[0].clientX;
            clientY = e.touches[0].clientY;
        } else {
            clientX = (e as MouseEvent).clientX;
            clientY = (e as MouseEvent).clientY;
        }
        
        dragState.value.startX = clientX - dragState.value.x;
        dragState.value.startY = clientY - dragState.value.y;

        window.addEventListener('mousemove', onDrag, { passive: false });
        window.addEventListener('mouseup', stopDrag);
        window.addEventListener('touchmove', onDrag, { passive: false });
        window.addEventListener('touchend', stopDrag);
    }
    
    function onDrag(e: MouseEvent | TouchEvent) {
        if (!isDragging.value) return;
        
        e.preventDefault();
        e.stopPropagation();
        
        let clientX, clientY;
        if (window.TouchEvent && e instanceof TouchEvent) {
            clientX = e.touches[0].clientX;
            clientY = e.touches[0].clientY;
        } else {
            clientX = (e as MouseEvent).clientX;
            clientY = (e as MouseEvent).clientY;
        }
        
        dragState.value.x = clientX - dragState.value.startX;
        dragState.value.y = clientY - dragState.value.startY;
    }
    
    function stopDrag() {
        isDragging.value = false;
        window.removeEventListener('mousemove', onDrag);
        window.removeEventListener('mouseup', stopDrag);
        window.removeEventListener('touchmove', onDrag);
        window.removeEventListener('touchend', stopDrag);
    }

    preloadSound(selectSoundUrl);
    preloadSound(cashOutSoundUrl);

    const props = withDefaults(defineProps<{
        player: Player,
        showInventory: boolean,
        selectedPiece?: PieceBlueprint | any | null,
        isCampaign?: boolean,
        hasPin?: boolean,
        playerName?: string,
        isPlayerActive?: boolean
    }>(), {
        isPlayerActive: true
    });

    const isMoneyTriggering = ref(false);
    let moneyTriggerTimeout: ReturnType<typeof setTimeout> | null = null;

    function triggerMoneyPulse() {
        playSoundFx(cashOutSoundUrl, 1.0);
        isMoneyTriggering.value = false;
        nextTick(() => {
            isMoneyTriggering.value = true;
            if (moneyTriggerTimeout) clearTimeout(moneyTriggerTimeout);
            moneyTriggerTimeout = setTimeout(() => {
                isMoneyTriggering.value = false;
            }, 500);
        });
    }

    watch(
        () => [props.player, props.player.money] as const,
        ([newPlayer, newMoney], [oldPlayer, oldMoney]) => {
            // Only play when the money of the SAME player instance increases (skip new game / load game swaps)
            if (newPlayer === oldPlayer && newMoney > oldMoney) {
                triggerMoneyPulse();
            }
        }
    );
    
    const emit = defineEmits<{
        (e: 'selectBlueprint', blueprint: PieceBlueprint): void;
        (e: 'deselectPiece'): void;
        (e: 'highlightPlacements', blueprint: PieceBlueprint): void;
        (e: 'startPlacementDrag', blueprint: PieceBlueprint): void;
        (e: 'sellBlueprint', id:string):void;
        (e: 'sellItem', id:string):void;
        (e: 'applyItem', payload: {item: Item, id:string}):void;
        (e: 'sellAdmin', id:string):void;//TODO
        (e: 'reorderAdmins', admins: Admin[]):void;
        (e: 'closeInventory'):void;
        (e: 'openInventory'):void;
        (e: 'requestLoadPin'):void;
        (e: 'toggleShop'):void;
    }>();

    const selectedItem = ref<Item | null>(null)
    const selectedAdmin = ref<Item | null>(null)
    
    function openInventoryController(piece: PieceBlueprint) {
        if (!props.isPlayerActive) return;
        emit('selectBlueprint', piece);
    }

    // Derived/computed properties
    const memoryUsage = computed(() => 
        `${props.player.usedMemory}/${props.player.memory}`
    );

    function onUseItem(item: Item) {
        if (!props.isPlayerActive) return;
        if(props.selectedPiece && !('tiles' in props.selectedPiece) && item.targetType === 'blueprint'){
            emit("applyItem", { item, id: props.selectedPiece.id })  
        } else {//not for a blueprint so no id needed, may change later
            console.log('using: ', item.name)
            emit("applyItem", { item, id: '' })  
        }
    }

    function selectItem(item: Item){
        selectedItem.value = item;
        return;
    }
    function deselectItem(){
        selectedItem.value = null;
        return;
    }
    function selectAdmin(item: Item){
        selectedAdmin.value = item;
        return;
    }
    function deselectAdmin(){
        selectedAdmin.value = null;
        return;
    }

    const dragIndex = ref<number | null>(null);

    const adminContainerRef = ref<HTMLElement | null>(null);
    const containerWidth = ref(0);
    let resizeObserver: ResizeObserver | null = null;

    onMounted(() => {
        if (adminContainerRef.value) {
            containerWidth.value = adminContainerRef.value.getBoundingClientRect().width;
            resizeObserver = new ResizeObserver((entries) => {
                for (let entry of entries) {
                    containerWidth.value = entry.contentRect.width;
                }
            });
            resizeObserver.observe(adminContainerRef.value);
        }
    });

    onUnmounted(() => {
        if (resizeObserver) {
            resizeObserver.disconnect();
        }
    });

    const adminLayout = computed(() => {
        const count = props.player.admins.length;
        if (count === 0) {
            return { size: 70, overlap: 0 };
        }
        
        const available = containerWidth.value > 0 ? Math.max(0, containerWidth.value - 16) : 9999;
        const idealS = (available - 5 * (count - 1)) / count;
        const size = Math.max(30, Math.min(70, Math.floor(idealS)));
        
        let overlap = 0;
        if (size === 30 && count > 1) {
            const minRequired = count * 30 + 5 * (count - 1);
            if (minRequired > available) {
                const excess = minRequired - available;
                overlap = excess / (count - 1);
            }
        }
        
        return {
            size,
            overlap
        };
    });

    function onDragStart(index: number) {
        console.log('dragging');
    dragIndex.value = index;
    }

    function onDrop(dropIndex: number) {
        console.log('dropping');
        if (dragIndex.value === null) return;

        const newOrder = [...props.player.admins];
        const moved = newOrder.splice(dragIndex.value, 1)[0];
        newOrder.splice(dropIndex, 0, moved);

        dragIndex.value = null;

        // Tell parent to update player.admins
        emit("reorderAdmins", newOrder);
    }

    function startPlacementDrag(bp: PieceBlueprint) {
        if (!props.isPlayerActive) return;
        emit("highlightPlacements", bp)
        emit("startPlacementDrag", bp)
    }
    function deselectPiece() {
        emit("deselectPiece");
    }

    defineExpose({
        deselectPiece
    });

    function getAdminCount() {
        return props.player.admins.length - props.player.admins.filter(a => a.compressed).length;
    }
</script>

<template>
    <div class="player p-4 border rounded-lg bg-gray-100 shadow-md w-64">
        <div class="flex full-width">
            <!-- Money -->
            <div class="player-info">
                <div v-if="playerName" class="p1-name">{{ playerName }}</div>
                <span v-else class="os">
                    <div v-if="player.iconID !== undefined && player.iconID >= 0" class="sprite-icon" :style="getSpriteStyle(player.iconID)"></div>
                    <template v-else>
                        {{ String.fromCodePoint(parseInt(player.osunicode.replace('U+', ''), 16), 0xFE0F) }}
                    </template>
                </span>
                <span class="money-counter" :class="{ 'is-triggering': isMoneyTriggering }" style="text-align: left;"><strong class="text-yellow">$:</strong> {{ props.player.money }}</span>

                <div v-if="!isCampaign" class="lives-row">
                    <span
                        v-for="n in (Math.max(0, Math.floor(player.lives || 0)))"
                        :key="n"
                        class="life-icon"
                        :style="getSpriteStyle(468)"
                    ></span>
                </div>
            </div>
            <div class="admin-middle-container" ref="adminContainerRef">
                <div class="admin-header flex">
                    <span class=""><strong>Admins:</strong> {{ getAdminCount() }}/{{ props.player.adminSlots }}</span>
                </div>
                <ul class="admins">
                    <li v-for="(item, index) in props.player.admins"
                        :class="{ 'z-top': selectedAdmin === item }"
                        :key="item.id"
                        draggable="true"
                        @dragstart="onDragStart(index)"
                        @dragover.prevent
                        @drop="onDrop(index)"
                        :style="index > 0 && adminLayout.overlap > 0 ? { marginLeft: `-${adminLayout.overlap}px` } : {}"
                        class="p-1 border rounded mb-1 flex items-center">
                        <ItemView
                            :item="item"
                            type="admin"
                            cssclass="inventory"
                            :tileSize="adminLayout.size"
                            :canBuy="false"
                            :showController="(selectedAdmin === item)"
                            :hideSpeechBubble="props.player.difficulty === 0"
                            @sell="$emit('sellAdmin', item.id)"
                            @select="selectAdmin"
                            @deselect="deselectAdmin"
                        />
                    </li>
                </ul>
            </div>
            <div class="right-container">
                <button id="inventory-btn" class="inv-btn mt-2 px-2 py-1 bg-blue-500 text-white rounded" :disabled="!isPlayerActive" @click="$emit('openInventory')">{{showInventory ? 'Hide' : 'Inventory' }}<span class="phone-hide"></span></button>
                <div class="flex">
                    <div v-if="!isCampaign && hasPin" class="pin-btn node startNode clickable visible" @click="$emit('requestLoadPin')" title="Return to pinned save state">
                        <div class="pins">
                            <div class="pins-top"></div>
                            <div class="pins-bottom"></div>
                            <div class="pins-left"></div>
                            <div class="pins-right"></div>
                        </div>
                        <div class="node-inner">
                            <div class="node-inner-content">
                                <div class="icon" :style="{ ...getSpriteStyle(163), width: '24px', height: '24px', display: 'inline-block', color: 'transparent' }">
                                    <template v-if="!getSpriteStyle(163).backgroundImage">📌</template>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div v-if="!isCampaign && isPlayerActive && player.hasAdmin('Convenience Store')" class="pin-btn node startNode clickable visible" @click="$emit('toggleShop')">
                        <div class="pins">
                            <div class="pins-top"></div>
                            <div class="pins-bottom"></div>
                            <div class="pins-left"></div>
                            <div class="pins-right"></div>
                        </div>
                        <div class="node-inner">
                            <div class="node-inner-content">
                                <div class="icon" :style="{ ...getSpriteStyle(266), width: '24px', height: '24px', display: 'inline-block', color: 'transparent' }">
                                    <template v-if="!getSpriteStyle(266).backgroundImage">🏪</template>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>

    </div>
    <!-- Inventory Popup -->
    <Teleport to="#overlay-root">
    <div id="inventory" v-if="showInventory" class="inventory mt-3 border-t pt-2" :style="{ transform: `translate(${dragState.x}px, ${dragState.y}px)` }">
        <!-- Memory -->
        <div class="inventory-head" @mousedown="startDrag" @touchstart="startDrag" :style="{ cursor: isDragging ? 'grabbing' : 'grab' }">
            <p><strong>{{ playerName ? `${playerName} — ` : '' }}Memory:</strong> {{ memoryUsage }}</p>
            <button class="top-right" @click="$emit('closeInventory')">X</button>
        </div>
        <slot />
        <div class="inventory-body">
            <h3 class="font-semibold">Programs</h3>
            <div v-if="props.player.programs.length === 0" class="empty-msg">No programs</div>
            <ul class="inventory-relative">
                <BlueprintView
                v-for="pieceBlueprint in player.programs"
                :key="pieceBlueprint.id"
                :blueprint="pieceBlueprint"
                :tileSize="70"
                cssclass="inventory"
                :class="'placed-'+pieceBlueprint.isPlaced"
                @select="openInventoryController"
                @mousedown="startPlacementDrag(pieceBlueprint)"
                />
            </ul>
            <h3 class="font-semibold mt-2">Items</h3>
            <div v-if="props.player.items.length === 0" class="empty-msg">No items</div>
            <ul class="inventory-relative">
                <li
                v-for="item in props.player.items"
                class="p-1 border rounded mb-1 flex items-center"
                :class="{ 'z-top': selectedItem === item }"
                >
                    <ItemView 
                    :item="item"
                    type="consumable"
                    cssclass="inventory"
                    :tileSize="70"
                    :canBuy= "false"
                    :showController="(selectedItem === item && isPlayerActive)"
                    @sell="isPlayerActive ? $emit('sellItem', item.id) : undefined"
                    @use="onUseItem"
                    @select="selectItem"
                    @deselect="deselectItem"
                    />
                </li>
            </ul>
        </div>
    </div>
    </Teleport>
</template>

<style scoped>
    .flex {
        display: flex;
        width: 100%;
    }
    .player, .inventory {
        font-family: 'Courier New', Courier, monospace;
        background-color: rgba(20, 20, 20, 0.92);
        color: white;
        width: 100%;
        display: flex;
        max-width: 1280px;
        border: 2px solid #444;
        border-radius: 10px;
        padding: 10px 14px;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.7);
        z-index: 50;
    }
    .admin-header {
        position: absolute;
        top: 0.4rem;
        margin-left: 0.5rem;
        font-size: 0.95rem;
        color: #ddd;
        span {
            margin-right: 0.5rem;
        }
        strong {
            color: #2fc5eb;
        }
    }
    .full-width {
        align-items: center;
    }
    .player-info {
        position: relative;
        width: 15%;
        line-height: 1.3;
        text-align: left;
    }
    .pin-btn {
        position: relative;
        width: 36px;
        height: 36px;
        cursor: pointer;
        margin-top: 4px;
        z-index: 1;
        transition: transform 0.15s ease;
    }
    .pin-btn:hover {
        transform: scale(1.08);
    }
    .pin-btn .node-inner {
        text-align: center;
        height: 100%;
        background: #141414;
        border: 1px solid #444;
        border-radius: 4px;
        color: white;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-direction: column;
        user-select: none;
    }
    .pin-btn:hover .node-inner {
        border-color: #2fc5eb;
    }
    .pin-btn .pins {
        position: absolute;
        z-index: -1;
        width: 80%;
        height: 80%;
    }
    .pin-btn .pins-left,
    .pin-btn .pins-right,
    .pin-btn .pins-top,
    .pin-btn .pins-bottom {
        position: absolute;
        width: 100%;
        height: 100%;
        top: 4%;
        border-top: 2px dotted white;
        border-bottom: 2px dotted white;
        border-right: 2px dotted white;
        border-left: 2px dotted white;
    }
    .pin-btn .pins-top {
        left: 4%;
        top: -9%;
    }
    .pin-btn .pins-bottom {
        left: 10%;
        top: 20%;
    }
    .pin-btn .pins-left {
        left: -10%;
    }
    .pin-btn .pins-right {
        left: 20%;
    }
    .os {
        font-size: 24px;
        margin: 0;
        text-align: left;
        display: block;
    }
    .p1-name {
        font-weight: bold;
        color: #2fc5eb;
        font-size: 1rem;
        text-align: left;
        text-shadow: 0 0 8px rgba(47, 197, 235, 0.35);
    }
    .sprite-icon {
        width: 32px;
        height: 32px;
        display: inline-block;
        background-size: cover;
    }
    .lives-row {
        display: flex;
        flex-wrap: wrap;
        gap: 2px;
        align-items: center;
        margin-top: 2px;
    }
    .life-icon {
        width: 20px;
        height: 20px;
        display: inline-block;
        flex-shrink: 0;
    }
    .inv-btn {
        background-color: #222;
        border: 2px solid #444;
        color: #2fc5eb;
        padding: 0.45rem 0.85rem;
        border-radius: 6px;
        font-family: 'Courier New', Courier, monospace;
        font-weight: bold;
        font-size: 0.95rem;
        cursor: pointer;
        transition: all 0.2s ease;
    }
    .inv-btn:hover:not(:disabled) {
        background-color: #333;
        border-color: #2fc5eb;
        transform: scale(1.05);
    }
    .inventory {
        text-align: left;
        color: #fff;
        padding: 1rem;
        margin: 0;
        display: block;
        top: 0;
        height: 75%;
        width: 100%;
        z-index: 9999;
        left: 0;
        background-color: rgba(20, 20, 20, 0.94);
        backdrop-filter: blur(6px);
        border: 2px solid #444;
        border-radius: 10px;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.85);
        .top-right {
            position: fixed;
            top: 0.45rem;
            right: 0.5rem;
            background-color: #333;
            border: 1px solid #666;
            color: #ddd;
            padding: 0.15rem 0.55rem;
            border-radius: 4px;
            font-family: inherit;
            font-weight: bold;
            cursor: pointer;
            transition: all 0.15s ease;
        }
        .top-right:hover {
            background-color: #444;
            border-color: #2fc5eb;
            color: #2fc5eb;
        }
        h3, p, button, strong {
            text-align: left;
            margin: 6px;
            font-size: 14px;
        }
        h3 {
            color: #2fc5eb;
            font-size: 1rem;
            font-weight: bold;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            border-bottom: 1px solid #383838;
            padding-bottom: 4px;
            margin: 10px 6px 6px 6px;
            text-shadow: 0 0 8px rgba(47, 197, 235, 0.3);
        }
    }
    .empty-msg {
        color: #aaa;
        font-size: 0.85rem;
        margin: 4px 6px 10px 6px;
    }
    .inventory-head {
        background-color: #222;
        border-bottom: 2px solid #444;
        padding: 0.6rem 0.85rem;
        margin: -1rem -1rem 0.75rem -1rem;
        border-top-left-radius: 8px;
        border-top-right-radius: 8px;
        p {
            background-color: transparent;
            margin: 0;
            color: #ddd;
            font-size: 0.95rem;
        }
        strong {
            color: #2fc5eb;
            margin: 0;
            font-size: 0.95rem;
        }
    }
    .inventory-body {
        overflow: visible;
        height: 80%;
        z-index: 2;
    }
    .admins, .inventory-relative {
        top: 0.5rem;
        margin: 0;
        padding: 0 12px 0 12px;
        position: relative;
        display: flex;
        gap: 5px;
        list-style: none;
    }
    .admins {
        justify-content: flex-start;
    }
    .inventory-relative {
        display: grid;
        grid-template-columns: 1fr 1fr 1fr 1fr;
        width: 50%;
    }
    .right-container {
        width: 15%;
        display: flex;
        flex-direction: column;
        align-items: center;
    }
    .z-top {
        position: relative;
        z-index: 1000;
    }
    .admin-middle-container {
        width: 70%;
    }
    .admins li {
        transition: transform 0.2s ease, margin 0.2s ease, z-index 0.2s ease;
        position: relative;
    }
    .admins li:hover {
        z-index: 100 !important;
    }
    .inv-btn:disabled {
        opacity: 0.45;
        cursor: not-allowed;
    }
    .money-counter {
        display: inline-block;
        font-weight: bold;
        font-size: 1rem;
        color: #fff;
        transition: transform 0.2s ease;
    }
    @keyframes moneyTrigger {
        0% {
            transform: scale(1);
            filter: brightness(1) drop-shadow(0 0 0px yellow);
        }
        50% {
            transform: scale(1.3);
            filter: brightness(1.3) drop-shadow(0 0 12px yellow);
        }
        100% {
            transform: scale(1);
            filter: brightness(1) drop-shadow(0 0 0px yellow);
        }
    }
    .money-counter.is-triggering {
        z-index: 9999 !important;
        animation: moneyTrigger 0.5s ease-in-out;
    }
    @media (max-width: 500px) {
        .phone-hide {
            display: none;
        }
        .inventory {
            position: fixed;
            left: 7.5vw;
            top: 30vh;
            width: 85vw;
            height: 40vh;
            bottom: unset;
        }
        .inv-btn {
            padding: 3px 6px;
            font-size: 10px;
        }
    }
</style>