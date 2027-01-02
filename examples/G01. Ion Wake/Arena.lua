-- Ion Wake. The input nodes report window pixels and a persistent press count.
inputs = { tick=Tick, aimX=Number(400), aimY=Number(250), clicks=Number(), fire=Number(), pulseCount=Number(),
    north=Number(), south=Number(), east=Number(), west=Number() }
properties = { speed=Number(355), killsRequired=Number(5), fireInterval=Number(0.13) }
outputs = {
    fired=Number(), destroyed=Number(), charged=Number(), pulsed=Number(), damaged=Number(),
    points=Number(), level=Number(1), best=Number(), startX=Number(256), endX=Number(-900),
    cueX=Number(265), shipX=Number(400), shipY=Number(250), dirX=Number(1), dirY=Number(),
    pulseX=Number(400), pulseY=Number(250), age=Number(3), charge=Number(),
    hull=Number(3), flash=Number(), mode=Number(), reach=Number(960),
    path1=Number(), linger1=Number(1), flying1=Number(),
    path2=Number(), linger2=Number(1), flying2=Number(),
    path3=Number(), linger3=Number(1), flying3=Number(),
    path4=Number(), linger4=Number(1), flying4=Number(),
    path5=Number(), linger5=Number(1), flying5=Number(),
    path6=Number(), linger6=Number(1), flying6=Number(),
    path7=Number(), linger7=Number(1), flying7=Number(),
    path8=Number(), linger8=Number(1), flying8=Number(),
    path9=Number(), linger9=Number(1), flying9=Number(),
    path10=Number(), linger10=Number(1), flying10=Number(),
    bx1=Number(-1000), by1=Number(), vx1=Number(), vy1=Number(),
    bx2=Number(-1000), by2=Number(), vx2=Number(), vy2=Number(),
    bx3=Number(-1000), by3=Number(), vx3=Number(), vy3=Number(),
    bx4=Number(-1000), by4=Number(), vx4=Number(), vy4=Number(),
    bx5=Number(-1000), by5=Number(), vx5=Number(), vy5=Number(),
    bx6=Number(-1000), by6=Number(), vx6=Number(), vy6=Number(),
    bx7=Number(-1000), by7=Number(), vx7=Number(), vy7=Number(),
    bx8=Number(-1000), by8=Number(), vx8=Number(), vy8=Number(),
    bx9=Number(-1000), by9=Number(), vx9=Number(), vy9=Number(),
    bx10=Number(-1000), by10=Number(), vx10=Number(), vy10=Number(),
    x1=Number(), y1=Number(), fade1=Number(),
    x2=Number(), y2=Number(), fade2=Number(),
    x3=Number(), y3=Number(), fade3=Number(),
    x4=Number(), y4=Number(), fade4=Number(),
    x5=Number(), y5=Number(), fade5=Number(),
    x6=Number(), y6=Number(), fade6=Number(),
    x7=Number(), y7=Number(), fade7=Number(),
    x8=Number(), y8=Number(), fade8=Number(),
    x9=Number(), y9=Number(), fade9=Number(),
    x10=Number(), y10=Number(), fade10=Number(),
    x11=Number(), y11=Number(), fade11=Number(),
    x12=Number(), y12=Number(), fade12=Number()
}

local t,play,last,high = 0,0,0,0
local x,y,u,v,life,shield,score,wave = 400,250,1,0,3,0,0,1
local px,py,clock,chain = 400,250,4,0
local fireId,killId,readyId,pulseId,damageId=0,0,0,0,0
local swarm,shots = {},{}
local slot,delay,lastPulse = 0,0,0
local function clearShots()
    for j=1,10 do shots[j]={x=-1000,y=0,u=0,v=0,path=0,linger=1,flying=0} end
end
clearShots()
local function length(a,b) return math.sqrt(a*a+b*b) end
local function spawn(i)
    local a = i*2.4 + t*1.7
    local dx,dy = math.cos(a), math.sin(a)
    local r = math.min(408/(math.abs(dx)+0.001),218/(math.abs(dy)+0.001))
    swarm[i] = {x=400+r*dx,y=251+r*dy,f=0}
end
local function launch()
    play,x,y,u,v,life,shield,score,wave = 1,400,250,1,0,3,0,0,1
    clearShots()
    chain,clock,delay=0,4,0
    for i=1,12 do spawn(i) end
end
function tick(delta)
    local dt = math.min(delta,0.05)
    t = t + dt
    local click = clicks > last
    last = clicks
    local needed = math.max(1,math.floor(killsRequired))
    local pulse = pulseCount > lastPulse and play==1 and chain>=needed
    lastPulse = pulseCount
    clock = clock+dt
    shield = math.max(0,shield-dt)
    if click and play ~= 1 then launch() end
    if play == 1 then
        local a,b = east-west,south-north
        local step = speed*dt/math.max(1,length(a,b))
        x=math.max(22,math.min(778,x+a*step))
        y=math.max(58,math.min(442,y+b*step))
        local dx,dy=aimX-x,aimY-y
        local distance=length(dx,dy)
        if distance>0.1 then u,v=dx/distance,dy/distance end
        delay=delay-dt
        if pulse then
            pulseId=pulseId+1
            px,py,clock,chain=x,y,0,0
            clearShots()
        elseif (fire>0 or click) and delay<=0 then
            fireId=fireId+1
            slot=slot%10+1
            shots[slot]={x=x+12*u,y=y+12*v,u=u,v=v,path=0,linger=0,flying=1}
            delay=math.max(0.1,fireInterval)
        end
        -- Sweep each bolt against the closest drone along this frame's segment.
        for j=1,10 do
            local b=shots[j]
            if b.flying==1 then
                local travel,hit=760*dt,0
                for i=1,12 do
                    local e=swarm[i]
                    if e.f==0 then
                        local dx,dy=e.x-b.x,e.y-b.y
                        local along=math.max(0,math.min(travel,dx*b.u+dy*b.v))
                        if length(dx-along*b.u,dy-along*b.v)<15 then
                            travel,hit=along,i
                        end
                    end
                end
                b.path=b.path+travel
                b.x,b.y=b.x+travel*b.u,b.y+travel*b.v
                if hit>0 then
                    swarm[hit].f=0.01
                    killId=killId+1
                    if chain==needed-1 then readyId=readyId+1 end
                    chain=math.min(needed,chain+1)
                    score=score+100
                end
                if hit>0 or b.x<8 or b.x>792 or b.y<40 or b.y>460 then b.flying=0 end
            end
        end
    end
    for j=1,10 do
        local b=shots[j]
        if b.flying==0 then b.linger=math.min(1,b.linger+dt) end
        emit("path"..j,b.path) emit("linger"..j,b.linger) emit("flying"..j,b.flying)
        emit("bx"..j,b.x) emit("by"..j,b.y)
        emit("vx"..j,b.u) emit("vy"..j,b.v)
    end
    for i=1,12 do
        if play == 0 then
            local a = i*0.523599+t*0.22
            swarm[i] = {x=400+319*math.cos(a),y=250+166*math.sin(a),f=0}
        end
        local e = swarm[i]
        if play == 1 then
            if e.f>0 then
                e.f=e.f+dt
                if e.f>1.05 and clock>1+i*0.08 then spawn(i) end
            elseif pulse then
                e.f=0.01
                score=score+100
            else
                local a,b=x-e.x,y-e.y
                local d=math.max(0.01,length(a,b))
                local speedNow = (39+12*(i%3)+math.min(85,wave*7))*dt/d
                -- Pink darts hunt directly, purple kites orbit, amber sparks lunge.
                local bend = 0
                if i%3 == 1 then bend = 0.88*math.sin(i+t*2) end
                if i%3 == 2 then speedNow = speedNow*(1+0.8*math.sin(i+t*4)) end
                e.x=e.x+(a-b*bend)*speedNow
                e.y=e.y+(b+a*bend)*speedNow
                if d<17 and shield<=0 then
                    e.f=0.01
                    damageId=damageId+1
                    life=life-1
                    shield=1.2
                    if life==0 then play,clock=2,4 end
                end
            end
        end
        if play==2 and e.f>0 then e.f=e.f+dt end
        emit("x"..i,e.x)
        emit("y"..i,e.y)
        emit("fade"..i,e.f)
    end
    wave=1+math.floor(score/1800)
    high=math.max(high,score)
    emit("shipX",x) emit("shipY",y) emit("dirX",u) emit("dirY",v)
    emit("pulseX",px) emit("pulseY",py) emit("age",clock)
    emit("charge",chain/needed)
    emit("reach",960) emit("hull",life) emit("flash",shield)
    emit("fired",fireId) emit("destroyed",killId) emit("charged",readyId)
    emit("pulsed",pulseId) emit("damaged",damageId)
    emit("points",score) emit("best",high) emit("level",wave) emit("mode",play)
    emit("startX",play==0 and 256 or -900)
    emit("endX",play==2 and 268 or -900)
    emit("cueX",play~=1 and 265 or -900)
end
