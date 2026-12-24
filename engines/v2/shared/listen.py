import sys,subprocess,numpy as np,sherpa_onnx
D='/home/claude/smp2/shared/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8/'
R=sherpa_onnx.OfflineRecognizer.from_transducer(encoder=D+'encoder.int8.onnx',decoder=D+'decoder.int8.onnx',joiner=D+'joiner.int8.onnx',tokens=D+'tokens.txt',num_threads=2,model_type='nemo_transducer')
a=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',sys.argv[1],'-f','f32le','-ac','1','-ar','16000','-'],capture_output=True).stdout,np.float32)
for s0,s1 in ((0,99),(5.0,7.2)): s=R.create_stream(); s.accept_waveform(16000,a[int(s0*16000):int(s1*16000)]); R.decode_stream(s); print(s.result.text)
