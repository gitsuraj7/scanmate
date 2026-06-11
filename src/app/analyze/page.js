"use client";

import { useEffect, useState, Suspense, useCallback, useRef } from "react";
import { useSearchParams, useRouter } from "next/navigation";

function formatBytes(bytes) {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

function AnalyzeContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const targetPath = searchParams.get("path");
  const quickScan = searchParams.get("quickScan") === "true";

  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState("overview"); // overview, types, junk, unused, paths
  const [streamProgress, setStreamProgress] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [jobId, setJobId] = useState(null);
  
  const [selectedType, setSelectedType] = useState(null);
  const [typeFiles, setTypeFiles] = useState([]);
  const [typeLoading, setTypeLoading] = useState(false);
  
  const [duplicates, setDuplicates] = useState(null);
  const [dupeLoading, setDupeLoading] = useState(false);
  
  const pollRef = useRef(null);
  
  const openInExplorer = async (path) => {
    try {
      await fetch('/api/explorer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filePath: path })
      });
    } catch(e) {}
  };

  const deleteFile = async (path) => {
    if (!confirm("Are you sure you want to move this file to the Recycle Bin?")) return;
    
    try {
      const res = await fetch('/api/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filePath: path })
      });
      const data = await res.json();
      if (data.status === 'success') {
        alert("File moved to Recycle Bin safely.");
        
        // Remove from local UI state
        setStats(prev => {
          if (!prev) return prev;
          const newStats = { ...prev };
          
          if (newStats.largestFiles) {
            newStats.largestFiles = newStats.largestFiles.filter(f => f.path !== path);
          }
          if (newStats.junkFiles) {
            newStats.junkFiles = newStats.junkFiles.filter(f => f.path !== path);
          }
          if (newStats.unusedFiles) {
            newStats.unusedFiles = newStats.unusedFiles.filter(f => f.path !== path);
          }
          if (newStats.allPaths) {
            newStats.allPaths = newStats.allPaths.filter(p => p !== path);
          }
          
          return newStats;
        });
        
        setDuplicates(prev => {
          if (!prev) return prev;
          return prev.map(group => {
            const newFiles = group.files.filter(f => f.p !== path);
            if (newFiles.length === group.files.length) return group;
            return {
              ...group,
              files: newFiles,
              wastedSpace: group.size * Math.max(0, newFiles.length - 1)
            };
          }).filter(group => group.files.length > 1); // remove group if only 1 file left
        });
        
        setSelectedFile(null); // Close modal
      } else {
        alert("Error: " + data.error);
      }
    } catch(e) {
      alert("Failed to delete file.");
    }
  };

  const startScan = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    setStreamProgress({ message: "Starting scan...", filesScanned: 0, foldersScanned: 0, totalSize: 0 });

    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }

    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetPath, forceRefresh, quickScan }),
      });
      const data = await res.json();

      if (data.status === "complete") {
        setStats(data.stats);
        if (data.jobId) setJobId(data.jobId);
        setLoading(false);
        return;
      }

      if (data.status === "error") {
        setError(data.error);
        setLoading(false);
        return;
      }

      // Scan is running — set initial stats structure and start polling
      const currentJobId = data.jobId;
      setJobId(currentJobId);
      if (data.progress) setStreamProgress(data.progress);
      if (data.stats) setStats(data.stats);

      pollRef.current = setInterval(async () => {
        try {
          const pollRes = await fetch("/api/scan?jobId=" + currentJobId);
          const pollData = await pollRes.json();

          if (pollData.status === "running") {
            setStreamProgress(pollData.progress);
            if (pollData.stats) setStats(pollData.stats);
          } else if (pollData.status === "complete") {
            if (pollRef.current) {
              clearInterval(pollRef.current);
              pollRef.current = null;
            }
            setStats(pollData.stats);
            setLoading(false);
          } else if (pollData.status === "error") {
            if (pollRef.current) {
              clearInterval(pollRef.current);
              pollRef.current = null;
            }
            setError(pollData.error);
            setLoading(false);
          } else {
            if (pollRef.current) {
              clearInterval(pollRef.current);
              pollRef.current = null;
            }
            setError("Scan job lost");
            setLoading(false);
          }
        } catch (pollErr) {
          // Ignore network errors and retry
        }
      }, 250); // Poll every 250ms for buttery updates

    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  }, [targetPath, quickScan]);

  useEffect(() => {
    if (!targetPath) {
      router.push("/");
      return;
    }
    startScan();

    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [startScan, router, targetPath]);

  if (!targetPath) return null;

  if (error) {
    return (
      <div className="card text-center mt-8" style={{ border: "1px solid var(--accent-danger)" }}>
        <h2 style={{ color: "var(--accent-danger)" }} className="mb-4">Scan Failed</h2>
        <p>{error}</p>
        <button className="btn btn-secondary mt-4" onClick={() => router.push("/")}>Go Back</button>
      </div>
    );
  }

  // Initial spinner during the very first POST request before returning stats structure
  if (!stats && loading) {
    return (
      <div className="card text-center mt-8" style={{ border: "1px solid rgba(255, 255, 255, 0.08)", background: "rgba(10, 10, 10, 0.85)" }}>
        <h2 style={{ fontSize: "1.25rem", color: "var(--accent-primary)", letterSpacing: "0.05em" }} className="mb-4">
          Initializing {quickScan ? "Quick Scan" : "Deep Scan"}...
        </h2>
        <p className="path-text">Target: {targetPath}</p>
      </div>
    );
  }

  if (!stats) return null;

  const typeEntries = Object.entries(stats.typeDistribution).sort((a, b) => b[1].size - a[1].size);

  return (
    <div>
      {/* Header Info */}
      <div className="flex justify-between items-center mb-8">
        <div>
          <h2 style={{ fontSize: "1.5rem", fontWeight: 300, letterSpacing: "-0.01em" }}>
            Analysis Results 
            {stats.cached && <span className="badge" style={{ marginLeft: "1rem" }}>Loaded from Cache</span>}
          </h2>
          <p className="path-text">Target: {targetPath}</p>
        </div>
        <div className="flex gap-2">
          <button 
            className="btn btn-secondary" 
            onClick={() => startScan(true)}
            disabled={loading}
            style={{ opacity: loading ? 0.5 : 1 }}
          >
            Force Rescan
          </button>
          <button className="btn btn-primary" onClick={() => router.push("/")}>New Scan</button>
        </div>
      </div>

      {/* Live Scanning Progress Overlay at Top */}
      {loading && (
        <div className="card mb-8" style={{
          background: "rgba(255, 255, 255, 0.02)",
          borderColor: "rgba(255, 255, 255, 0.08)",
          boxShadow: "0 8px 32px 0 rgba(0, 0, 0, 0.4)",
          padding: "1rem 1.5rem"
        }}>
          <div className="flex justify-between items-center mb-2">
            <span style={{ fontSize: "0.85rem", fontWeight: "500", color: "var(--text-primary)", letterSpacing: "0.05em" }}>
              ⚡ SCANNING IN PROGRESS {quickScan ? "(QUICK SCAN)" : "(DEEP SCAN)"}
            </span>
            <span style={{ fontSize: "0.75rem", fontFamily: "monospace", color: "var(--text-secondary)" }}>
              {(streamProgress?.filesScanned || 0).toLocaleString()} Files / {(streamProgress?.foldersScanned || 0).toLocaleString()} Folders
            </span>
          </div>
          
          <div className="progress-container" style={{ background: "rgba(255, 255, 255, 0.03)", height: "4px" }}>
            <div className="progress-bar" style={{
              width: "100%",
              background: "linear-gradient(to right, transparent, var(--text-primary), transparent)",
              animation: "pulse 1.5s infinite"
            }}></div>
          </div>
          
          <div className="path-text mt-2" style={{ fontSize: "0.75rem", opacity: 0.5, fontFamily: "monospace" }}>
            {streamProgress?.message || "Traversing directory structure..."}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 mb-8" style={{ borderBottom: "1px solid var(--border-color)", paddingBottom: "1rem" }}>
          {["overview", "duplicates", "types", "junk", "unused", "paths"].map((tab) => (
            <button
              key={tab}
              className={`btn ${activeTab === tab ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setActiveTab(tab)}
              style={{
                textTransform: "capitalize",
                padding: "0.5rem 1.5rem",
                opacity: activeTab === tab ? 1 : 0.7,
                boxShadow: activeTab === tab ? "0 4px 15px rgba(var(--accent-primary-rgb), 0.3)" : "none"
              }}
            >
              {tab === "paths" ? "Largest Files" : tab}
            </button>
          ))}
      </div>

      {/* Overview Tab */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-3">
          <div className="card text-center">
            <h3 className="path-text" style={{ width: "100%", margin: "0 auto" }}>Total Size</h3>
            <p style={{ fontSize: "2rem", fontWeight: "300", color: "var(--accent-primary)", marginTop: "0.5rem" }}>
              {formatBytes(stats.totalSize || (streamProgress?.totalSize || 0))}
            </p>
          </div>
          <div className="card text-center">
            <h3 className="path-text" style={{ width: "100%", margin: "0 auto" }}>Total Files</h3>
            <p style={{ fontSize: "2rem", fontWeight: "300", color: "var(--accent-success)", marginTop: "0.5rem" }}>
              {(stats.fileCount || (streamProgress?.filesScanned || 0)).toLocaleString()}
            </p>
          </div>
          <div className="card text-center">
            <h3 className="path-text" style={{ width: "100%", margin: "0 auto" }}>Total Folders</h3>
            <p style={{ fontSize: "2rem", fontWeight: "300", color: "var(--accent-warning)", marginTop: "0.5rem" }}>
              {(stats.folderCount || (streamProgress?.foldersScanned || 0)).toLocaleString()}
            </p>
          </div>
          
          <div className="card" style={{ gridColumn: "span 3" }}>
            <h3 className="mb-4">Top 10 Largest Files</h3>
            <div className="list-container">
              {stats.largestFiles.slice(0, 10).map((file, i) => (
                <div key={i} className="list-item file-item-interactive" onClick={() => setSelectedFile(file)}>
                  <span className="path-text" title={file.path}>{file.path}</span>
                  <span className="size-text">{formatBytes(file.size)}</span>
                </div>
              ))}
              {stats.largestFiles.length === 0 && (
                <div className="list-item text-center justify-center">No files discovered yet.</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* File Types Tab */}
      {activeTab === "types" && (
        <div className="card">
          <h3 className="mb-4">Storage by File Type</h3>
          <div className="list-container">
            {typeEntries.map(([ext, data], i) => {
              const total = stats.totalSize || 1;
              const percent = ((data.size / total) * 100).toFixed(1);
              return (
                <div key={i} className="list-item file-item-interactive flex-col" style={{ alignItems: "stretch", gap: "0.4rem" }} onClick={() => {
                  if (jobId) {
                    setSelectedType(ext);
                    setTypeLoading(true);
                    fetch(`/api/scan/type?jobId=${jobId}&type=${encodeURIComponent(ext)}`)
                      .then(res => res.json())
                      .then(d => {
                        setTypeFiles(d.files || []);
                        setTypeLoading(false);
                      }).catch(() => setTypeLoading(false));
                  }
                }}>
                  <div className="flex justify-between items-center">
                    <span style={{ fontWeight: "500" }}>
                      {ext || "(no extension)"} 
                      <span className="badge" style={{ marginLeft: "0.5rem" }}>{data.count.toLocaleString()} files</span>
                    </span>
                    <span className="size-text">{formatBytes(data.size)} ({percent}%)</span>
                  </div>
                  {/* Horizontal visual breakdown bar */}
                  <div style={{ height: "4px", background: "rgba(255, 255, 255, 0.03)", borderRadius: "2px", overflow: "hidden" }}>
                    <div style={{
                      height: "100%",
                      width: `${percent}%`,
                      background: "var(--text-primary)",
                      borderRadius: "2px",
                      transition: "width 0.3s ease"
                    }}></div>
                  </div>
                </div>
              );
            })}
            {typeEntries.length === 0 && (
              <div className="list-item text-center justify-center">No file types identified yet.</div>
            )}
          </div>
        </div>
      )}

        {/* --- DUPLICATES TAB --- */}
        {activeTab === "duplicates" && (
          <div className="card" style={{ animation: "fadeInUp 0.4s ease" }}>
            <div className="flex justify-between items-center mb-6">
              <h2 style={{ fontSize: "1.5rem" }}>Duplicate Files</h2>
              {!duplicates && !dupeLoading && (
                <button className="btn btn-primary" onClick={() => {
                  if (jobId) {
                    setDupeLoading(true);
                    fetch(`/api/scan/duplicates?jobId=${jobId}`)
                      .then(res => res.json())
                      .then(data => {
                        setDuplicates(data.duplicates || []);
                        setDupeLoading(false);
                      }).catch(() => setDupeLoading(false));
                  }
                }}>
                  Find Duplicates
                </button>
              )}
            </div>
            
            {dupeLoading && <div className="list-item text-center justify-center">Analyzing files for identical size and hashes...</div>}
            
            {duplicates && duplicates.length === 0 && (
              <div className="list-item text-center justify-center">No major duplicates found!</div>
            )}
            
            {duplicates && duplicates.length > 0 && (
              <div className="list-container" style={{ maxHeight: "60vh", overflowY: "auto" }}>
                <div className="mb-4 text-center" style={{ color: "var(--accent-warning)", fontWeight: "500" }}>
                  Found {duplicates.length} duplicate groups wasting {formatBytes(duplicates.reduce((acc, g) => acc + g.wastedSpace, 0))}
                </div>
                {duplicates.map((group, i) => (
                  <div key={i} className="mb-4 p-4" style={{ background: "rgba(0,0,0,0.3)", borderRadius: "8px", border: "1px solid var(--glass-border)" }}>
                    <div className="flex justify-between mb-2">
                      <strong style={{ color: "var(--text-primary)" }}>Identical File Size: {formatBytes(group.size)}</strong>
                      <span className="badge" style={{ background: "rgba(255,100,100,0.2)", color: "rgb(255,150,150)" }}>
                        Wasted: {formatBytes(group.wastedSpace)}
                      </span>
                    </div>
                    {group.files.map((f, j) => (
                      <div key={j} className="list-item file-item-interactive mb-1" onClick={() => setSelectedFile(f)} style={{ padding: "0.4rem 0.8rem", background: "rgba(255,255,255,0.02)" }}>
                        <span className="path-text" title={f.p}>{f.p}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      {/* Junk Tab */}
      {activeTab === "junk" && (
        <div className="card">
          <div className="flex justify-between items-center mb-4">
            <h3>Junk & Empty Files</h3>
            <span className="badge badge-danger">{stats.junkFiles.length} Found</span>
          </div>
          <p className="path-text mb-4" style={{ maxWidth: "100%" }}>
            Shows empty files (0 Bytes) and unusually large files (&gt;500MB) which could be temp files, caches, or installers.
          </p>
          <div className="list-container">
            {stats.junkFiles.map((item, i) => (
              <div key={i} className="list-item file-item-interactive" onClick={() => setSelectedFile(item)}>
                <span className="path-text" title={item.path} style={{ maxWidth: "80%" }}>
                  <span className={`badge ${item.type.includes('empty') ? 'badge-danger' : ''}`} style={{ marginRight: "0.5rem" }}>
                    {item.type.replace('_', ' ')}
                  </span>
                  {item.path}
                </span>
                <span className="size-text">{formatBytes(item.size)}</span>
              </div>
            ))}
            {stats.junkFiles.length === 0 && (
              <div className="list-item text-center justify-center">No junk files found.</div>
            )}
          </div>
        </div>
      )}

      {/* Unused Files Tab */}
      {activeTab === "unused" && (
        <div className="card">
          <div className="flex justify-between items-center mb-4">
            <h3>Unused Files (&gt;30 Days)</h3>
            <span className="badge badge-danger">{stats.unusedFiles.length} Found</span>
          </div>
          <p className="path-text mb-4" style={{ maxWidth: "100%" }}>
            Files that haven't been modified in over 30 days. Perfect candidates for backup or cleanup.
          </p>
          <div className="list-container">
            {stats.unusedFiles.map((item, i) => (
              <div key={i} className="list-item file-item-interactive" onClick={() => setSelectedFile(item)}>
                <div className="flex flex-col" style={{ maxWidth: "70%" }}>
                  <span className="path-text" title={item.path} style={{ maxWidth: "100%" }}>{item.path}</span>
                  <span style={{ fontSize: "0.75rem", color: "var(--text-secondary)", marginTop: "2px" }}>
                    Last modified: {new Date(item.lastModified).toLocaleDateString()}
                  </span>
                </div>
                <span className="size-text">{formatBytes(item.size)}</span>
              </div>
            ))}
            {stats.unusedFiles.length === 0 && (
              <div className="list-item text-center justify-center">No unused files found.</div>
            )}
          </div>
        </div>
      )}

      {/* Paths Tab */}
      {activeTab === "paths" && (
        <div className="card">
          <h3 className="mb-4">Scanned File Paths ({stats.allPaths.length} shown)</h3>
          <div className="list-container">
            {stats.allPaths.map((p, i) => (
              <div key={i} className="list-item file-item-interactive" style={{ padding: "0.5rem 1rem", fontSize: "0.8rem" }} onClick={() => setSelectedFile({ path: p })}>
                <span className="path-text" style={{ maxWidth: "100%" }}>{p}</span>
              </div>
            ))}
            {stats.allPaths.length === 0 && (
              <div className="list-item text-center justify-center">No paths crawled yet.</div>
            )}
            {stats.allPaths.length >= 1000 && (
              <div className="list-item text-center justify-center" style={{ color: "var(--text-secondary)" }}>
                ... showing first 1,000 files ...
              </div>
            )}
          </div>
        </div>
      )}
      {/* File Details Modal */}
      {selectedFile && (
        <div className="modal-overlay" onClick={() => setSelectedFile(null)}>
          <div className="card modal-content" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontSize: "1.25rem", color: "var(--accent-primary)", marginBottom: "1rem" }}>File Details</h3>
            
            <div style={{ background: "rgba(0,0,0,0.3)", padding: "1rem", borderRadius: "8px", border: "1px solid var(--glass-border)", marginBottom: "1.5rem" }}>
              <p style={{ wordBreak: "break-all", color: "var(--text-primary)", fontFamily: "monospace", fontSize: "0.9rem" }}>
                {selectedFile.path || selectedFile.p}
              </p>
            </div>
            
            <div className="grid grid-cols-2" style={{ gap: "1rem" }}>
              <div>
                <p style={{ color: "var(--text-secondary)", fontSize: "0.8rem", textTransform: "uppercase", letterSpacing: "0.05em" }}>Size</p>
                <p style={{ fontSize: "1.5rem", color: "var(--accent-primary)", fontWeight: "300" }}>
                  {(selectedFile.size ?? selectedFile.s) !== undefined ? formatBytes(selectedFile.size ?? selectedFile.s) : "Unknown"}
                </p>
              </div>
              
              {(selectedFile.ext || selectedFile.e || selectedFile.type) && (
                <div>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.8rem", textTransform: "uppercase", letterSpacing: "0.05em" }}>Type / Category</p>
                  <p style={{ fontSize: "1.25rem", color: "var(--text-primary)", fontWeight: "300", marginTop: "0.25rem" }}>
                    <span className="badge">{selectedFile.ext || selectedFile.e || selectedFile.type?.replace('_', ' ')}</span>
                  </p>
                </div>
              )}
              
              {selectedFile.lastModified && (
                <div style={{ gridColumn: "span 2" }}>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.8rem", textTransform: "uppercase", letterSpacing: "0.05em" }}>Last Modified</p>
                  <p style={{ fontSize: "1rem", color: "var(--text-primary)" }}>
                    {new Date(selectedFile.lastModified).toLocaleString()}
                  </p>
                </div>
              )}
            </div>
            
            <div className="flex justify-between mt-8 pt-4" style={{ borderTop: "1px solid var(--glass-border)" }}>
              <button className="btn btn-secondary" onClick={() => setSelectedFile(null)}>Close</button>
              <div className="flex gap-2">
                <button className="btn btn-secondary" style={{ color: "var(--accent-danger)", borderColor: "var(--accent-danger)" }} onClick={() => deleteFile(selectedFile.path || selectedFile.p)}>Delete</button>
                <button className="btn btn-primary" onClick={() => openInExplorer(selectedFile.path || selectedFile.p)}>Open in Explorer</button>
              </div>
            </div>
          </div>
        </div>
      )}
      
      {/* Type Details Modal */}
      {selectedType !== null && (
        <div className="modal-overlay" onClick={() => setSelectedType(null)}>
          <div className="card modal-content" onClick={(e) => e.stopPropagation()} style={{ display: 'flex', flexDirection: 'column', maxHeight: '85vh' }}>
            <div className="flex justify-between items-center mb-4">
              <h3 style={{ fontSize: "1.25rem", color: "var(--accent-primary)" }}>
                Files of type <span className="badge">{selectedType || "unknown"}</span>
              </h3>
              <button className="btn btn-secondary" style={{ padding: "0.3rem 0.6rem" }} onClick={() => setSelectedType(null)}>X</button>
            </div>
            
            <div className="list-container" style={{ flex: 1, overflowY: "auto", border: "1px solid var(--glass-border)", background: "rgba(0,0,0,0.2)" }}>
              {typeLoading ? (
                <div className="list-item text-center justify-center">Loading files...</div>
              ) : typeFiles.length === 0 ? (
                <div className="list-item text-center justify-center">No files found.</div>
              ) : (
                typeFiles.map((file, i) => (
                  <div key={i} className="list-item file-item-interactive" onClick={() => setSelectedFile(file)}>
                    <span className="path-text" title={file.path}>{file.path}</span>
                    <span className="size-text">{formatBytes(file.size)}</span>
                  </div>
                ))
              )}
            </div>
            
            <div className="mt-4 pt-2 text-center" style={{ color: "var(--text-secondary)", fontSize: "0.8rem" }}>
              Showing up to 500 largest files. Click any file to view details or open in Explorer.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AnalyzePage() {
  return (
    <Suspense fallback={<p>Loading...</p>}>
      <AnalyzeContent />
    </Suspense>
  );
}
