"use client";

import { type ReactNode } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";

export type DragHandleProps = ReturnType<typeof useSortable>["listeners"] & ReturnType<typeof useSortable>["attributes"];

/**
 * Accessible drag-and-drop list: pointer and touch dragging (after a small
 * movement so clicks still work), plus keyboard (focus the handle, Space to
 * lift, arrows to move, Space to drop) with screen-reader announcements.
 */
export function SortableList<T>({
  items,
  getId,
  onReorder,
  layout = "list",
  className,
  as: Tag = "ul",
  children,
}: {
  items: T[];
  getId: (item: T) => string;
  onReorder: (next: T[]) => void;
  layout?: "list" | "grid";
  className?: string;
  as?: "ul" | "div";
  children: (item: T, index: number, handle: DragHandleProps) => ReactNode;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = items.map(getId);

  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    const from = ids.indexOf(String(e.active.id));
    const to = ids.indexOf(String(e.over.id));
    if (from < 0 || to < 0) return;
    onReorder(arrayMove(items, from, to));
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={ids} strategy={layout === "grid" ? rectSortingStrategy : verticalListSortingStrategy}>
        <Tag className={className}>
          {items.map((item, i) => (
            <SortableItem key={ids[i]} id={ids[i]!} as={Tag === "ul" ? "li" : "div"}>
              {(handle) => children(item, i, handle)}
            </SortableItem>
          ))}
        </Tag>
      </SortableContext>
    </DndContext>
  );
}

function SortableItem({ id, as: Tag, children }: { id: string; as: "li" | "div"; children: (handle: DragHandleProps) => ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <Tag
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("relative", isDragging && "z-10 opacity-90 [&>*]:shadow-[0_20px_50px_-20px_rgba(0,0,0,0.6)]")}
    >
      {children({ ...attributes, ...listeners } as DragHandleProps)}
    </Tag>
  );
}

export function DragHandle({ handle, label, className }: { handle: DragHandleProps; label: string; className?: string }) {
  return (
    <button
      type="button"
      {...handle}
      aria-label={label}
      className={cn("cursor-grab touch-none rounded-md p-1.5 text-fg-subtle hover:bg-surface hover:text-fg active:cursor-grabbing", className)}
    >
      <GripVertical className="size-4" />
    </button>
  );
}
