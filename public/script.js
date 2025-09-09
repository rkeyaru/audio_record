(() => {
  const startBtn = document.getElementById('startBtn');
  const stopBtn = document.getElementById('stopBtn');
  const playBtn = document.getElementById('playBtn');
  const pauseBtn = document.getElementById('pauseBtn');
  const resetBtn = document.getElementById('resetBtn');
  const preview = document.getElementById('audioPreview');
  const statusEl = document.getElementById('recordingStatus');
  const submitBtn = document.getElementById('submitBtn');
  const form = document.getElementById('dataForm');
  const resultEl = document.getElementById('result');

  let mediaRecorder = null;
  let recordedChunks = [];
  let audioBlob = null;
  let audioUrl = null;

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function updateButtons({ recording = false, hasAudio = false } = {}) {
    startBtn.disabled = recording;
    stopBtn.disabled = !recording;
    playBtn.disabled = !hasAudio;
    pauseBtn.disabled = !hasAudio;
    resetBtn.disabled = !hasAudio;
    submitBtn.disabled = !hasAudio;
  }

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorder = new MediaRecorder(stream);
      recordedChunks = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          recordedChunks.push(e.data);
        }
      };

      mediaRecorder.onstart = () => setStatus('Recording...');
      mediaRecorder.onstop = () => {
        audioBlob = new Blob(recordedChunks, { type: 'audio/webm' });
        if (audioUrl) URL.revokeObjectURL(audioUrl);
        audioUrl = URL.createObjectURL(audioBlob);
        preview.src = audioUrl;
        setStatus('Recording stopped. You can play or submit.');
        updateButtons({ recording: false, hasAudio: true });
      };

      mediaRecorder.start();
      updateButtons({ recording: true, hasAudio: false });
    } catch (err) {
      console.error(err);
      setStatus('Microphone permission denied or unavailable.');
    }
  }

  function stopRecording() {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      mediaRecorder.stop();
      mediaRecorder.stream.getTracks().forEach((t) => t.stop());
    }
  }

  function playAudio() {
    if (preview.src) {
      preview.play();
    }
  }

  function pauseAudio() {
    preview.pause();
  }

  function resetAudio() {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioBlob = null;
    audioUrl = null;
    preview.removeAttribute('src');
    preview.load();
    setStatus('Not recording');
    updateButtons({ recording: false, hasAudio: false });
  }

  startBtn.addEventListener('click', startRecording);
  stopBtn.addEventListener('click', stopRecording);
  playBtn.addEventListener('click', playAudio);
  pauseBtn.addEventListener('click', pauseAudio);
  resetBtn.addEventListener('click', resetAudio);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    resultEl.textContent = '';
    if (!audioBlob) {
      resultEl.textContent = 'Please record audio first';
      return;
    }

    const formData = new FormData(form);
    // Name audio file predictably
    const fileName = `recording_${Date.now()}.webm`;
    formData.append('audio', audioBlob, fileName);

    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting...';

    try {
      const res = await fetch('/api/submit', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit');
      resultEl.textContent = `Submitted successfully. ID: ${data.id}`;
      resultEl.style.color = '#10b981';
      resetAudio();
      form.reset();
    } catch (err) {
      console.error(err);
      resultEl.textContent = err.message || 'Submission failed';
      resultEl.style.color = '#ef4444';
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Submit';
    }
  });

  // Initialize state
  updateButtons({ recording: false, hasAudio: false });
})();


