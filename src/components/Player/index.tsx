import React, { useState, useRef, useEffect } from "react";
import * as d3 from "d3";
import SoundDriver from "./SoundDriver";

function Player() {
  const soundController = useRef<SoundDriver>(new SoundDriver());
  const [loading, setLoading] = useState(false);
  const [hasFile, setHasFile] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const xScaleRef = useRef<d3.ScaleLinear<number, number> | null>(null);

  useEffect(() => {
    soundController.current.onTimeUpdate((time) => {
      setCurrentTime(time);
    });
  }, []);

  useEffect(() => {
    if (!xScaleRef.current || !svgRef.current) return;

    const xCoord = xScaleRef.current(currentTime);

    d3.select(svgRef.current)
      .select(".cursor-group")
      .attr("transform", `translate(${xCoord}, 0)`);
  }, [currentTime]);

  const handleStop = () => {
    soundController.current.stop();
    setCurrentTime(0);
  };

  const drawChart = (audioBuffer: AudioBuffer) => {
    if (!svgRef.current) return;

    const svgElement = d3.select(svgRef.current);
    svgElement.selectAll("*").remove();

    const channelData = audioBuffer.getChannelData(0);
    const width = 700;
    const height = 160;
    const paddingBottom = 20;

    svgElement.attr("width", width).attr("height", height);

    const numberOfBars = 140;
    const blockSize = Math.floor(channelData.length / numberOfBars);
    const filteredData: number[] = [];

    for (let i = 0; i < numberOfBars; i++) {
      const blockStart = blockSize * i;
      let sum = 0;
      for (let j = 0; j < blockSize; j++) {
        sum += Math.abs(channelData[blockStart + j]);
      }
      filteredData.push(sum / blockSize);
    }

    const xScale = d3
      .scaleLinear()
      .domain([0, audioBuffer.duration])
      .range([0, width]);

    xScaleRef.current = xScale;

    const yScale = d3
      .scaleLinear()
      .domain([0, d3.max(filteredData) || 1])
      .range([0, height - paddingBottom]);

    const barWidth = (width / numberOfBars) * 0.7;

    svgElement
      .append("g")
      .attr("class", "waveform-bars")
      .selectAll("rect")
      .data(filteredData)
      .enter()
      .append("rect")
      .attr("x", (_, index) => (width / numberOfBars) * index)
      .attr("y", (d) => (height - paddingBottom - yScale(d)) / 2)
      .attr("width", barWidth)
      .attr("height", (d) => yScale(d))
      .attr("fill", "#cbd5e1")
      .attr("rx", 3);

    const cursorGroup = svgElement
      .append("g")
      .attr("class", "cursor-group")
      .style("cursor", "ew-resize")
      .attr("transform", `translate(0, 0)`);

    cursorGroup
      .append("line")
      .attr("x1", 0)
      .attr("y1", 12)
      .attr("x2", 0)
      .attr("y2", height - paddingBottom)
      .attr("stroke", "#ff4d4f")
      .attr("stroke-width", 2);

    cursorGroup
      .append("path")
      .attr("d", d3.symbol().type(d3.symbolTriangle).size(80)())
      .attr("fill", "#ff4d4f")
      .attr("transform", "rotate(180) translate(0, -6)");

    const dragZone = cursorGroup
      .append("rect")
      .attr("x", -10)
      .attr("y", 0)
      .attr("width", 20)
      .attr("height", height)
      .attr("fill", "transparent");

    const dragHandler = d3
      .drag<SVGRectElement, unknown>()
      .on("drag", (event) => {
        let mouseX = event.x;
        if (mouseX < 0) mouseX = 0;
        if (mouseX > width) mouseX = width;

        const newTime = xScale.invert(mouseX);
        setCurrentTime(newTime);
      })
      .on("end", (event) => {
        let mouseX = event.x;
        if (mouseX < 0) mouseX = 0;
        if (mouseX > width) mouseX = width;

        const targetTime = xScale.invert(mouseX);
        soundController.current.play(targetTime);
      });

    dragZone.call(dragHandler as never);
  };

  const processFile = async (file: File) => {
    setLoading(true);
    try {
      const buffer = await soundController.current.loadAudioFile(file);
      setDuration(buffer.duration);
      setCurrentTime(0);
      setHasFile(true);
      drawChart(buffer);
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (e) {
      alert("Помилка при читанні аудіофайлу.");
    } finally {
      setLoading(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const formatTime = (time: number) => {
    const mins = Math.floor(time / 60);
    const secs = Math.floor(time % 60);
    return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
  };

  return (
    <div style={styles.playerContainer}>
      <h2 style={styles.title}>Advanced Web Audio Player</h2>

      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        style={{
          ...styles.dropZone,
          borderColor: isDragging ? "#4f46e5" : "#cbd5e1",
          backgroundColor: isDragging ? "#f5f3ff" : "#f8fafc",
        }}
      >
        <p style={{ margin: 0, color: "#64748b" }}>
          {loading
            ? "Обробка файлу..."
            : "Перетягніть аудіофайл (.mp3) сюди або натисніть кнопку"}
        </p>
        <input
          type="file"
          accept="audio/mp3"
          onChange={(e) =>
            e.target.files?.[0] && processFile(e.target.files[0])
          }
          style={styles.fileInput}
        />
      </div>

      <div
        style={{
          ...styles.chartContainer,
          display: hasFile ? "block" : "none",
        }}
      >
        <svg ref={svgRef} style={styles.svgStyle}></svg>
        <div style={styles.timeLabel}>
          <span>{formatTime(currentTime)}</span> /{" "}
          <span>{formatTime(duration)}</span>
        </div>
      </div>

      {hasFile && (
        <div style={styles.toolbar}>
          <div style={styles.buttonGroup}>
            <button
              style={{ ...styles.btn, ...styles.btnPlay }}
              onClick={() => soundController.current.play()}
            >
              ▶ Play
            </button>
            <button
              style={{ ...styles.btn, ...styles.btnPause }}
              onClick={() => soundController.current.pause()}
            >
              ⏸ Pause
            </button>
            <button
              style={{ ...styles.btn, ...styles.btnStop }}
              onClick={handleStop}
            >
              ⏹ Stop
            </button>
          </div>

          <div style={styles.volumeContainer}>
            <span style={{ fontSize: "14px", color: "#64748b" }}>🔊</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              defaultValue="0.8"
              onChange={(e) =>
                soundController.current.setVolume(parseFloat(e.target.value))
              }
              style={styles.volumeSlider}
            />
          </div>
        </div>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  playerContainer: {
    width: "760px",
    padding: "30px",
    background: "#ffffff",
    borderRadius: "16px",
    boxShadow:
      "0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.05)",
    fontFamily: "system-ui, -apple-system, sans-serif",
  },
  title: {
    margin: "0 0 20px 0",
    fontSize: "22px",
    color: "#1e293b",
    textAlign: "center",
    fontWeight: 700,
  },
  dropZone: {
    border: "2px dashed #cbd5e1",
    borderRadius: "12px",
    padding: "24px",
    textAlign: "center",
    position: "relative",
    cursor: "pointer",
    transition: "all 0.2s ease",
    marginBottom: "25px",
  },
  fileInput: {
    position: "absolute",
    top: 0,
    left: 0,
    width: "100%",
    height: "100%",
    opacity: 0,
    cursor: "pointer",
  },
  chartContainer: {
    position: "relative",
    marginBottom: "20px",
    background: "#f8fafc",
    borderRadius: "12px",
    padding: "10px",
  },
  svgStyle: {
    display: "block",
    margin: "0 auto",
    overflow: "visible",
  },
  timeLabel: {
    display: "flex",
    justifyContent: "flex-end",
    gap: "4px",
    marginTop: "8px",
    fontSize: "13px",
    color: "#475569",
    fontWeight: 500,
    paddingRight: "20px",
  },
  toolbar: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    background: "#f1f5f9",
    padding: "12px 24px",
    borderRadius: "12px",
  },
  buttonGroup: {
    display: "flex",
    gap: "10px",
  },
  btn: {
    border: "none",
    padding: "10px 18px",
    borderRadius: "8px",
    fontWeight: 600,
    fontSize: "14px",
    cursor: "pointer",
    transition: "all 0.15s ease",
    display: "flex",
    alignItems: "center",
    gap: "6px",
  },
  btnPlay: { background: "#4f46e5", color: "#fff" },
  btnPause: { background: "#e2e8f0", color: "#334155" },
  btnStop: { background: "#fecdd3", color: "#9f1239" },
  volumeContainer: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
  },
  volumeSlider: {
    WebkitAppearance: "none",
    appearance: "none",
    width: "100px",
    height: "6px",
    background: "#cbd5e1",
    borderRadius: "3px",
    outline: "none",
    cursor: "pointer",
  },
};

export default Player;
