"use client";

import { useMemo } from "react";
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
  rectSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { ImageCard } from "@/components/workbench/image-card";
import { useEditable, useWorkspace } from "@/lib/workspace/store";

export function ImageGrid() {
  const images = useWorkspace((state) => state.images);
  const sources = useWorkspace((state) => state.sources);
  const reorder = useWorkspace((state) => state.reorder);
  const editable = useEditable();

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const ids = useMemo(() => images.map((image) => image.id), [images]);
  const byId = useMemo(() => new Map(sources.map((source) => [source.id, source])), [sources]);

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) reorder(String(active.id), String(over.id));
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={ids} strategy={rectSortingStrategy}>
        <ul className="grid grid-cols-2 items-start gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {images.map((image, index) => {
            const source = byId.get(image.sourceId);
            if (!source) return null;
            return (
              <ImageCard
                key={image.id}
                image={image}
                source={source}
                position={index + 1}
                editable={editable}
              />
            );
          })}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
