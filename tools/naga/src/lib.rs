use naga::{
    back::{msl, wgsl},
    valid::{Capabilities, ValidationFlags, Validator},
    ScalarKind, TypeInner,
};
use serde_json::{json, Value};
use std::ffi::CString;

fn compile(source: &str) -> Result<Value, String> {
    // Validate the host intrinsic with WGSL's normal overload and type rules.
    // The actual implementation needs the draw's sampler table and atlas.
    let prelude = "fn sampleSlot(slot: u32, coord: vec2f) -> vec4f { return vec4f(0.0); } fn objectUV() -> vec2f { return vec2f(0.0); } fn sampleSize(slot: u32) -> vec2f { return vec2f(1.0); }";
    let combined = format!("{source}\n{prelude}");
    let module =
        naga::front::wgsl::parse_str(&combined).map_err(|e| e.emit_to_string(&combined))?;
    let info = Validator::new(ValidationFlags::all(), Capabilities::empty())
        .validate(&module)
        .map_err(|e| format!("{e:?}"))?;
    let signature = "Expected fn shade(color: vec4f, uv: vec2f, ...) -> vec4f";
    // Position and UV for quads, position/normal/UV for meshes, clip and UV after projection.
    let signatures: [(&str, &[u32]); 3] = [
        ("deform", &[2, 2]),
        ("meshVertex", &[3, 3, 2]),
        ("projectVertex", &[4, 2]),
    ];
    let stages: Vec<_> = signatures.into_iter().filter_map(|(name, args)| {
        module.functions.iter().find(|(_, f)| f.name.as_deref() == Some(name))
            .map(|(_, f)| (name, args, f))
    }).collect();
    if module.functions.len() != 4 + stages.len()
        || !module.entry_points.is_empty()
        || !module.global_variables.is_empty()
        || !module.constants.is_empty()
        || module.types.iter().any(|(_, t)| t.name.is_some())
    {
        return Err(signature.into());
    }
    let (_, f) = module
        .functions
        .iter()
        .find(|(_, f)| f.name.as_deref() == Some("shade"))
        .ok_or(signature)?;
    let width = |ty| match module.types[ty].inner {
        TypeInner::Scalar {
            kind: ScalarKind::Float,
            width: 4,
        } => 1,
        TypeInner::Vector {
            size,
            kind: ScalarKind::Float,
            width: 4,
        } => size as u32,
        _ => 0,
    };
    if f.name.as_deref() != Some("shade")
        || f.arguments.len() < 2
        || width(f.arguments[0].ty) != 4
        || width(f.arguments[1].ty) != 2
        || f.result.as_ref().map(|r| width(r.ty)) != Some(4)
    {
        return Err(signature.into());
    }
    // All stages share the reflected parameter block. Sampling requires fragment context.
    for &(name, fixed, vertex) in &stages {
        if vertex.arguments.len() != f.arguments.len() - 2 + fixed.len()
            || vertex.arguments.iter().zip(fixed).any(|(arg, n)| width(arg.ty) != *n)
            || vertex.result.as_ref().map(|r| width(r.ty)) != Some(fixed[0])
            || vertex.arguments[fixed.len()..].iter().zip(&f.arguments[2..]).any(|(a,b)| a.ty != b.ty)
            || vertex.expressions.iter().any(|(_, e)| matches!(e, naga::Expression::CallResult(_)))
        {
            let args = fixed.iter().map(|n| format!("vec{n}f")).collect::<Vec<_>>().join(", ");
            return Err(format!("Expected fn {name}({args}, ...) -> vec{}f with shade's material inputs and no texture reads",fixed[0]));
        }
    }
    if f.expressions.iter().any(|(_, e)| matches!(e, naga::Expression::CallResult(h)
        if stages.iter().any(|(name,_,_)| module.functions[*h].name.as_deref() == Some(name)))) {
        return Err("Vertex hooks cannot be called from shade".into());
    }
    let mut inputs = vec![];
    for arg in &f.arguments[2..] {
        let n = width(arg.ty);
        if n == 0 {
            return Err("Material inputs support f32, vec2f, vec3f or vec4f".into());
        }
        inputs.push(json!({"name":arg.name,"width":n}));
    }
    let (metal, _) = msl::write_string(&module, &info, &Default::default(), &Default::default())
        .map_err(|e| e.to_string())?;
    let web = wgsl::write_string(&module, &info, wgsl::WriterFlags::empty())
        .map_err(|e| e.to_string())?;
    // Emit the fragment stage first regardless of source order. Hosts supply the intrinsics.
    let stage = |name: &str| -> Result<&str,String> {
        let start = web.find(&format!("fn {name}(")).ok_or("Missing shader stage")?;
        let end = web[start..].find("\n}").ok_or("Incomplete shader stage")?;
        Ok(&web[start..start + end + 2])
    };
    let mut canonical = stage("shade")?.to_string();
    canonical.push('\n');
    for (name, _, _) in stages {
        canonical.push_str(stage(name)?);
        canonical.push('\n');
    }
    let web = canonical;
    let start = metal
        .find("metal::float4 sampleSlot(")
        .ok_or("Missing Metal sampleSlot")?;
    let end = metal[start..]
        .find("\n}")
        .ok_or("Incomplete Metal sampleSlot")?
        + start
        + 2;
    let mut metal = metal;
    metal.replace_range(start..end, "");
    let start = metal.find("metal::float2 objectUV(").ok_or("Missing Metal objectUV")?;
    let end = metal[start..].find("\n}").ok_or("Incomplete Metal objectUV")? + start + 2;
    metal.replace_range(start..end, "");
    let start = metal.find("metal::float2 sampleSize(").ok_or("Missing Metal sampleSize")?;
    let end = metal[start..].find("\n}").ok_or("Incomplete Metal sampleSize")? + start + 2;
    metal.replace_range(start..end, "");
    // Pass the draw context explicitly on Metal. Avoid shadowing a user input.
    let mut context = String::from("hemeSamples");
    while metal.contains(&context) {
        context.push('_');
    }
    let metal = metal
        .replacen("shade(", &format!("shade(::HemeSamples {context}, "), 1)
        .replace("sampleSlot(", &format!("{context}.read("))
        .replace("sampleSize(", &format!("{context}.size("))
        .replace("objectUV()", &format!("{context}.objectCoord"));
    Ok(json!({"inputs":inputs,"metal":metal,"web":web,"source":source}))
}

#[no_mangle]
pub unsafe extern "C" fn heme_compile(source: *const u8, len: usize) -> *mut std::ffi::c_char {
    let result = std::panic::catch_unwind(|| {
        let bytes = std::slice::from_raw_parts(source, len);
        std::str::from_utf8(bytes)
            .map_err(|e| e.to_string())
            .and_then(compile)
    })
    .unwrap_or_else(|_| Err("Naga compilation failed".into()))
    .unwrap_or_else(|e| json!({"error":e}));
    CString::new(result.to_string()).unwrap().into_raw()
}
#[no_mangle]
pub unsafe extern "C" fn heme_release(p: *mut std::ffi::c_char) {
    drop(CString::from_raw(p));
}

#[test]
fn reflection() {
    let v=compile("fn shade(color: vec4f, uv: vec2f, gain: vec3f) -> vec4f { return vec4f(color.rgb*gain,color.a); }").unwrap();
    assert_eq!(v["inputs"][0]["width"], 3);
    assert!(!v["web"].as_str().unwrap().contains("fn sampleSlot"));
    assert!(compile("fn shade() {}").is_err());
}

#[test]
fn indexed_sampling() {
    let v = compile(
        "fn shade(color: vec4f, uv: vec2f, layer: f32) -> vec4f {
        return sampleSlot(u32(layer), fract(uv*2.0)) + sampleSlot(4096u, uv.yx);
    }",
    )
    .unwrap();
    assert_eq!(v["inputs"].as_array().unwrap().len(), 1);
    // Metal loads the canonical WGSL from the command stream.
    let round_trip = compile(v["web"].as_str().unwrap()).unwrap();
    assert_eq!(round_trip["inputs"], v["inputs"]);
    assert_eq!(v["web"].as_str().unwrap().matches("sampleSlot(").count(), 2);
    assert_eq!(
        v["metal"]
            .as_str()
            .unwrap()
            .matches("hemeSamples.read(")
            .count(),
        2
    );
    assert!(
        compile("fn shade(c: vec4f, uv: vec2f) -> vec4f { return sampleSlot(1.0f, uv); }").is_err()
    );
}

#[test]
fn object_coordinates() {
    let code = compile("fn shade(c: vec4f, uv: vec2f) -> vec4f { return vec4f(objectUV(),uv); }").unwrap();
    assert!(code["metal"].as_str().unwrap().contains(".objectCoord"));
    assert!(!code["web"].as_str().unwrap().contains("fn objectUV"));
}

#[test]
fn sampler_dimensions() {
    let code = compile("fn shade(c: vec4f, uv: vec2f) -> vec4f { return sampleSlot(0u,uv+1.0/sampleSize(0u)); }").unwrap();
    assert!(code["metal"].as_str().unwrap().contains(".size("));
    assert!(!code["web"].as_str().unwrap().contains("fn sampleSize"));
    assert!(compile(code["web"].as_str().unwrap()).is_ok());
}

#[test]
fn deform_contract() {
    let fragment = "fn shade(c: vec4f, uv: vec2f, phase: f32) -> vec4f { return c; }";
    let vertex = "fn deform(p: vec2f, uv: vec2f, phase: f32) -> vec2f { return round(p + uv*phase); }";
    let code = compile(&format!("{vertex} {fragment}")).unwrap();
    assert!(code["metal"].as_str().unwrap().contains("deform("));
    let web = code["web"].as_str().unwrap();
    assert!(web.starts_with("fn shade("));
    assert!(compile(web).unwrap()["web"].as_str().unwrap().contains("fn deform("));
    assert!(compile(&format!("{fragment} {}",vertex.replace("phase: f32", "phase: vec2f"))).is_err());
    assert!(compile(&format!("{fragment} {}",vertex.replace("round(p + uv*phase)", "objectUV()"))).is_err());
}

#[test]
fn mesh_stages_share_parameters() {
    let code = "fn meshVertex(p: vec3f,n: vec3f,uv: vec2f,bias: f32) -> vec3f { return p+n*bias; }
        fn projectVertex(p: vec4f,uv: vec2f,bias: f32) -> vec4f { return vec4f(round(p.xy),p.zw); }
        fn shade(c: vec4f,uv: vec2f,bias: f32) -> vec4f { return c*sampleSlot(0u,uv); }";
    let first = compile(code).unwrap();
    let second = compile(first["web"].as_str().unwrap()).unwrap();
    for name in ["meshVertex(", "projectVertex("] {
        assert!(second["metal"].as_str().unwrap().contains(name));
    }
    assert!(compile(&code.replace("p+n*bias","sampleSlot(0u,uv).xyz")).is_err());
    assert!(compile(&code.replace("n: vec3f","n: vec2f").replace("p+n*bias","p")).is_err());
}
