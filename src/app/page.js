"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LimelightNav, DefaultQuickIcon, DefaultDeepIcon } from "./components/LimelightNav";

function formatBytes(bytes) {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

export default function Home() {
  const [disks, setDisks] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [customPath, setCustomPath] = useState("");
  const [quickScan, setQuickScan] = useState(true);
  const router = useRouter();

  useEffect(() => {
    Promise.all([
      fetch("/api/disks").then(res => res.json()),
      fetch("/api/history").then(res => res.json())
    ])
    .then(([diskData, historyData]) => {
      if (diskData.success && diskData.disks) setDisks(diskData.disks);
      if (historyData.history) setHistory(historyData.history);
      setLoading(false);
    })
    .catch((err) => {
      console.error(err);
      setLoading(false);
    });
  }, []);

  const handleScan = (targetPath) => {
    // Navigate to analyze page with targetPath and quickScan as query params
    router.push(`/analyze?path=${encodeURIComponent(targetPath)}&quickScan=${quickScan}`);
  };

  return (
    <div>
      {/* Premium Mode Selector Toggle */}
      <div className="flex flex-col items-center mb-8">
        <div style={{ marginBottom: "0.75rem" }}>
          <LimelightNav
            defaultActiveIndex={quickScan ? 0 : 1}
            onTabChange={(index) => setQuickScan(index === 0)}
            items={[
              { id: 'quick', icon: <DefaultQuickIcon />, label: 'Quick Scan' },
              { id: 'deep', icon: <DefaultDeepIcon />, label: 'Deep Scan' }
            ]}
          />
        </div>
        <p style={{ fontSize: "0.8rem", color: "var(--text-secondary)", textAlign: "center", maxWidth: "450px" }}>
          {quickScan 
            ? "Excludes operating system directories. Super fast scan focusing on user files & projects."
            : "Crawls every file and folder. Very thorough, but takes longer on large drives."
          }
        </p>
      </div>

      <section className="mb-8">
        <h2 className="mb-4" style={{ fontSize: "1.5rem" }}>
          Available Disks
        </h2>
        {loading ? (
          <p>Loading disks...</p>
        ) : disks.length === 0 ? (
          <p>No disks found.</p>
        ) : (
          <div className="grid grid-cols-2">
            {disks.map((disk) => {
              const used = disk.Size - disk.FreeSpace;
              const percent = (used / disk.Size) * 100;
              return (
                <div key={disk.DeviceID} className="card">
                  <div className="flex justify-between items-center mb-2">
                    <h3 style={{ fontSize: "1.25rem", fontWeight: "bold" }}>
                      Local Disk ({disk.DeviceID})
                    </h3>
                    <span className="badge">{disk.VolumeName || "Drive"}</span>
                  </div>
                  <p className="path-text mb-4">
                    {formatBytes(used)} used of {formatBytes(disk.Size)}
                  </p>
                  <div className="progress-container mb-4">
                    <div
                      className="progress-bar"
                      style={{ width: `${percent}%` }}
                    ></div>
                  </div>
                  <button
                    className="btn btn-primary"
                    onClick={() => handleScan(disk.DeviceID + "\\")}
                    style={{ width: "100%" }}
                  >
                    Scan Entire Drive
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="card">
        <h2 className="mb-4" style={{ fontSize: "1.5rem" }}>
          Scan Specific Folder
        </h2>
        <p className="path-text mb-4">
          Enter an absolute path (e.g., C:\Users\Username\Documents) to scan a specific folder instead of a full drive. This is much faster.
        </p>
        <div className="flex gap-4">
          <input
            type="text"
            className="input"
            placeholder="C:\Users\..."
            value={customPath}
            onChange={(e) => setCustomPath(e.target.value)}
          />
          <button
            className="btn btn-secondary"
            onClick={() => {
              if (customPath.trim()) handleScan(customPath.trim());
            }}
          >
            Scan Folder
          </button>
        </div>
      </section>

      {history.length > 0 && (
        <section className="card mt-8">
          <h2 className="mb-4" style={{ fontSize: "1.5rem" }}>
            Recent Scans
          </h2>
          <div className="list-container">
            {history.slice().reverse().slice(0, 5).map((h, i) => (
              <div key={i} className="list-item flex flex-col" style={{ alignItems: "flex-start", gap: "0.25rem" }}>
                <div className="flex justify-between" style={{ width: "100%" }}>
                  <span className="path-text" style={{ color: "var(--accent-primary)", fontWeight: "500" }}>{h.targetPath}</span>
                  <span className="size-text">{formatBytes(h.totalSize)}</span>
                </div>
                <div className="flex justify-between" style={{ width: "100%", fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                  <span>{new Date(h.timestamp).toLocaleString()}</span>
                  <span>{h.fileCount.toLocaleString()} files in {h.folderCount.toLocaleString()} folders</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
