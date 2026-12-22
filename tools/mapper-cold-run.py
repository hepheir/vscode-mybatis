import subprocess,os,time,json,pathlib
root=pathlib.Path('/tmp/mybatis-cold')
for i in range(10):
 for variant in (['baseline','final'] if i%2==0 else ['final','baseline']):
  result=root/f'{variant}-{i}.json';env=dict(os.environ,MYBATIS_HOST_RESULT=str(result));start=time.monotonic()
  subprocess.run(['code','--new-window','--user-data-dir',str(root/f'{variant}-user-{i}'),'--extensions-dir',f'/tmp/mybatis-perf-host/{variant}-ext','--extensionDevelopmentPath',f'/tmp/mybatis-perf-host/{variant}-ext/local-mybatis.mybatis-syntax-0.1.1','--extensionTestsPath',str(root/'harness/index.js'),'--disable-workspace-trust','/tmp/mybatis-perf-host/project'],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
  while not result.exists() and time.monotonic()-start<40:time.sleep(.2)
  print(variant,i,result.read_text() if result.exists() else 'TIMEOUT',flush=True)
