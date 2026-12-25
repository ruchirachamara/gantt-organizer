"use client";

type SceneBackdropProps = {
  variant?: "auth" | "app";
};

const SCENES = {
  auth: {
    left: "/characters/desk-worker.png",
    right: "/characters/auth-planner.png",
  },
  app: {
    left: "/characters/app-coder.png",
    right: "/characters/app-manager.png",
  },
} as const;

export const SceneBackdrop = ({ variant = "auth" }: SceneBackdropProps) => {
  const scene = SCENES[variant];
  return (
    <div className="scene-backdrop" aria-hidden="true">
      <img src={scene.left} alt="" className="scene-character scene-character-left" draggable={false} />
      <img src={scene.right} alt="" className="scene-character scene-character-right" draggable={false} />
    </div>
  );
};
