# ZINC — design

A Zachtronics-style construction game that makes the player reinvent
electromagnetism, 1820–1870 (with an epilogue to 1888), on one simulated
workbench. Static web app, no build step to serve, no server.

## 1. Pitch

It is 1820. You keep an instrument workshop. Natural philosophers, telegraph
companies and mill owners send commissions ("show whether current flows in
this line", "turn this lathe", "tell us the charge in this jar"). You paint
copper, iron and steel onto a bench, wire them to cells and keys, and the
client's inspector tests what you made. Builds are scored on **ZINC** (what
your cells dissolved), **COPPER** and **IRON**.

Four ideas carry the game:

1. **One physics, nothing named.** The engine solves Maxwell's equations in
   their magnetoquasistatic form on a 2-D bench, plus a circuit. It has no
   concept of "motor", "transformer", "relay" or "galvanometer". Those are
   arrangements of material the player discovers because the client's test
   cannot be passed otherwise. The game never names a phenomenon, a law or a
   device class; contract cards state the what and the acceptance test.
   Parts the period could buy keep their period names (Daniell cell, Leyden
   jar, thermopile). Things the player makes get neutral workshop labels
   ("Needle No. 1", "Needle No. 2"), which the player may rename. In this
   document, **bold** mechanisms in §7.2 are author notes, never shipped text.
2. **You see only what your instruments show.** No ammeter, no colour map of
   |B|, no "current: 1.23 A". At first the player has a compass, iron filings,
   an electroscope, and whatever galvanometer they build. A better view of the
   field (lines of force) is *earned* by a contract that measures it.
3. **Your instruments are your library.** An accepted instrument goes on the
   side table and is used in later contracts with its real sensitivity,
   settling time and drift. A sluggish first galvanometer slows every later
   measurement until the player improves it. A measured constant (your Earth's
   field, your resistance standard) is used downstream *with your error bar*.
4. **The hidden truth is per save.** Measure contracts have answers drawn per
   save (the town's Earth field, the jar's glass, the copper batch). Values
   cannot be looked up; they must be measured, and stated with an honest σ.

The 2-D bench is the central trick, as 3 digits were for MACHINE EPSILON: a
plane cross-section is cheap enough to solve live in a browser, and every
classical device of the period has a faithful 2-D cross-section.

## 2. The bench

### 2.1 The declared world

The bench is seen **from above**. Everything on it is an upright prism of
height ℓ = 5 cm (the "depth" of the 2-D model); nothing varies with height.
Consequences, all stated on the manual's first page:

- Currents run only up and down (⊙ out of the bench, ⊗ into it). A coil is
  two bundles of wire: up one side, down the other, joined by end turns above
  and below the bench. End turns have length, resistance and copper cost; they
  make no field.
- Fields lie in the bench plane. A long straight current's field falls as 1/r;
  a magnetized bar's far field falls as **1/r²** (a line dipole), and end-on
  and broadside fields are equal in size. A physicist must not carry 1/r³ over.
- Needles and rotors turn about upright pivots, in the plane. This is the
  real geometry of a tangent galvanometer, a compass and a vertical-shaft
  machine, seen from above.
- Earth's field is its horizontal component only, uniform beyond the room.
  Dip (the vertical component) does not exist on the bench.
- The bench sits in an empty room about 9× its width. The room's walls hold
  the flux crossing them at Earth's value (a fixed A on the wall; the field
  just inside the wall is not forced to be Earth's). Any net current on the
  bench returns along the walls.
- Solid pieces are **long prisms**: their eddy currents run up one part of
  the piece and down another and close through end paths that cost nothing
  and make no field. ℓ is the depth multiplier of that long-prism
  idealization, not a literal 5 cm object with real ends; short, squat
  conductors are therefore more effective here than on a real bench.
- The bench is magnetoquasistatic: no displacement current, no radiation.
  Capacitance exists only in components (§2.6, §2.8).
- Gravity points down into the bench and matters only for pivot friction.
- Modern units (m, kg, s, A, V, Ω, T) throughout; that is the one deliberate
  anachronism.

### 2.2 Materials (bench layer)

Each cell holds one material (moving bodies may part-fill cells, §3.4).

| material | σ (S/m) | magnetic | density | notes |
|---|---|---|---|---|
| air | 0 | μ0 | 0 | erase |
| soft iron | 1.0e7 | saturating, narrow loop (Hc ≈ 100 A/m, Bsat ≈ 2.0 T) | 7870 | optional **laminated** flag |
| steel | 6e6 | hard, wide loop (Hc ≈ 5 kA/m, Br ≈ 1.0 T) | 7850 | can be **magnetized** in a chosen direction (stroked with the lodestone) |
| copper | 5.8e7 | μ0 | 8960 | solid conductor, eddy currents |
| brass | 1.5e7 | μ0 | 8500 | structural, conducting (eddies are a nuisance) |
| wood / ivory | 0 | μ0 | 700 | structural, inert |
| wire ⊙ / ⊗ | stranded | μ0 | 8960 × fill | three gauges; part of a winding (§2.4) |
| lead | 4.8e6 | μ0 | 11340 | client objects only (BALANCE) |

Per-save hidden variation (§2.10): copper batch conductivity (±15 %, as
Thomson found in 1857), iron curves (±10 %), steel remanence, all resistance
temperature coefficients (±10 %).

### 2.3 Field equations

Unknown: the vertical magnetic vector potential A(x, y, t), with B = ∇×(A ẑ)
in the plane. Flux between two points per metre of height is A(P) − A(Q).

    ∇×H(B, history) = J_z,     J_z = J_wind + J_solid
    J_solid = σ (−DA/Dt + u_k)          in solid conductor k

- H(B, history) is the iron/steel law of §3.2 (air: H = B/μ0).
- DA/Dt is the rate of change of A **following the material**
  (∂A/∂t + v·∇A for a conductor moving with velocity v). It is discretised
  semi-Lagrangian (§3.4): the history term is A at the material's *previous*
  position, so the operator stays symmetric.
- u_k is the voltage per metre along conductor k, one unknown per connected
  piece of solid conductor, fixed by its net-current condition (§2.4).
- Laminated iron carries no J_z. Its classical eddy loss is kept as an extra
  field term H_lam = (σ d²/12) DB/Dt with sheet thickness d (stated per
  contract), where DB/Dt is taken **in the material's own frame** (for a
  rotor, the change of B as seen by the rotating sheet). Laminations still
  heat, and heat more as frequency rises; a sheet rotating in a steady field
  heats, flux turning with the sheet does not.
- Boundary: A = A_earth = B_E,x·y − B_E,y·x on the outer wall of the room.

### 2.4 Windings and solid conductors

- **Bundle**: a connected patch of ⊙ or ⊗ cells of one gauge. Turns
  N = ⌊fill × area / wire section⌋. Current density is uniform over the bundle
  (stranded: no eddies inside wire, no proximity effect).
- **Winding**: the player drags from a ⊙ bundle to a ⊗ bundle of equal turns;
  the turns go up one and down the other. A winding has two terminals in the
  wiring layer. Flux linkage λ = N ℓ (∫⊙ A / S⊙ − ∫⊗ A / S⊗), each bundle
  normalised by its own area, integrals over the bundle at its current pose.
  Resistance from wire
  length (2ℓ + 2 × end-turn span) × N, gauge, temperature. COPPER from the same
  length. A lumped self-capacitance from the winding's size and turns sits
  across its terminals (matters only for spark coils and AC).
- **Single lead**: a ⊙ bundle wired alone (Ørsted's straight wire). Its
  current returns along the room walls.
- **Solid conductor**: each connected piece of copper, brass, solid iron or
  steel carries zero net current (its ends are open, far above and below),
  unless the player wires it as a one-turn massive conductor.

### 2.5 Bodies

The player selects painted cells and makes them a **body**:

- **pivoted** (needle, rotor, rocking armature): pivot point, optional torsion
  fibre (three stiffnesses, hidden ±5 % per save) or spiral spring, angular
  stops, pivot friction (Coulomb + viscous), optional load (the client's lathe,
  the client's shaft at fixed speed);
- **sliding** (plunger, striker): axis, spring, stops;
- **attachments**: mirror (enables the lamp-and-scale readout, §4.1), pen
  (drives the recording drum), contact points (§2.7), flexible leads.

Mass and moment of inertia come from material densities × area × ℓ.
Forces and torques are the field's (Maxwell stress, §3.4); bodies need one
cell of air clearance around them and collide only with their own stops.
A wiring lead fixed to a body that turns more than ±1 revolution breaks
("lead wound off") — a rotor needs slip rings or a commutator.

### 2.6 The wiring layer

Drawn over the bench as orthogonal traces between terminals (KOHCTPYKTOP's
metal layer). Wire length costs COPPER at the chosen gauge and has
resistance; wiring traces make no field (they are "twisted pairs").

| component | model |
|---|---|
| Voltaic cell (Cu–Zn, acid) | E ≈ 1.0 V falling with recent charge drawn (polarization, τ_recover ≈ 30 s), internal R rising with it; hidden per save |
| Daniell cell | 1.10 V ± hidden 0.5 %, steady, internal R ≈ 2 Ω, slow drift with use |
| thermopile (Bi–Sb, n couples) | E = n × 100 μV/K × ΔT (ice / boiling water), low R, no zinc |
| electrostatic machine | high-impedance source, ~μA, voltage limited by leakage |
| key, reversing key | manual or driven by the contract's timeline |
| mercury cup | reliable low-resistance joint, removable link |
| contact pair | one point on a body, one fixed (§2.7) |
| commutator / slip rings / brushes | segments on a rotor; brushes at an adjustable rocker angle and width; conductance by overlap |
| Leyden jar | C from foil area / glass thickness × hidden glass ε_r, surface leakage (humidity), dielectric absorption (second RC branch) |
| resistance coil | lumped, wound off-bench (no field), wire alloy: copper, iron, German silver, platinum-silver; carbon rod; self-heating |
| spark gap | adjustable gap, breakdown per §2.7 |
| telegraph cable | distributed R, C, leakage G per km, 200-section ladder; local insulation strength (hidden flaws); breakdown is permanent |
| client loads | lamp (arc or incandescent), bell, lathe, telephone receiver (audible threshold, amplitude only) |

ZINC: each zinc cell dissolves Q × 65.38/(2F) = 0.339 mg per coulomb drawn
through it; cells in series each dissolve. Because a zinc total is an
integrating ammeter, it is shown only on the score card after a Verify of a
Build or Standardize contract, never live and never in Measure contracts (§5.6).

### 2.7 Contacts, arcs and sparks

One model for keys, interrupters, brushes and spark gaps, with two ways for an
arc to start:

- closed: contact resistance falling with overlap / spring force;
- **drawn arc** (contacts parting under current): the last metal bridge melts
  and an arc forms whenever the current exceeds the minimum arc current
  (≈ 0.4 A for copper) and the circuit can sustain the minimum arc voltage
  (≈ 12 V), *regardless of gap breakdown*. This is the arc at a key, an
  interrupter and a commutator brush.
- **cold-gap breakdown** (an open gap, including a drawn arc that went out):
  strikes when the voltage across exceeds V_b(g) ≈ 340 V + 3 kV/mm × g
  (hidden humidity ±10 %; 15 kV at 5 mm). This is the spark at a spark gap.
- a burning arc holds ≈ 15 V plus a resistance growing with gap length, and
  goes out when its current falls below the minimum arc current. Arc energy
  is drawn as a spark, heats, and **erodes** the contact (brushes have a wear
  budget per deck).
- The arc model is validated on the two campaign cases that depend on it:
  breaking an iron-cored coil (SPARK) and commutation at low voltage (LATHE).

Consequences the player discovers, not reads: a key breaking an iron-cored
coil sparks; a condenser across an interrupter stops the arc and makes the
secondary ring harder (Fizeau, 1853); brushes off the neutral plane spark.

### 2.8 Electrostatics (lumped)

Leyden jars, cable capacitance, winding self-capacitance, isolated brass
spheres (C = 4πε0 a), the Coulomb torsion balance (two small spheres, point
charges, torsion fibre) and the gold-leaf electroscope are lumped components
sharing one hidden constant ε0. **ε0 is never stated anywhere.** μ0 is
stated, as the definition of the ampere (§7.3, contract 4.3).

### 2.9 Heat

Each winding, resistance coil, solid conductor piece and iron region has a
lumped temperature (heat capacity from its mass, cooling to the room).
Resistances follow their temperature coefficients; cells and
thermopiles follow theirs. A winding above 120 °C chars its silk: the fault
"insulation charred" fails the deck. The room's temperature is set by the
contract (seasons, §5.4).

### 2.10 Noise and hidden truth

Every save slot has a seed. From it: the town (B_E horizontal, 14–20 μT,
with slow drift of ±20 nT, τ ≈ 5 min), the copper batch, glass, fibres, cell
constants, carbon's (negative) temperature coefficient, the lab's tremor
level (random torque on needles), thermoelectric offsets at dissimilar-metal
joints (μV per K of room temperature fluctuation), and the stray iron (the
stove, which is on the bench and visible). Instrument readings include
reading resolution (eye: 0.1 division; lamp and scale: 0.1 mm at the scale
distance chosen). Decks are deterministic given the seed.

### 2.11 The bench's laws (the manual's page for physicists)

The manual states exactly these simplifications, nothing hidden:

1. 2-D prism world, height ℓ, top view; dip ignored (§2.1).
2. Magnetoquasistatic bench; capacitance only in lumped components.
3. Room about 9× bench width; uniform Earth field beyond; net current returns at
   the walls.
4. Iron and steel: isotropic; one saturation curve plus a single "friction"
   hysteresis element (§3.2); no anisotropy, no minor-loop memory beyond it,
   no Curie point, no magnetostriction.
5. Laminated iron carries no vertical current; its loss is the classical
   formula for thin sheets, in the sheet's own frame.
6. Wire bundles: uniform current density. Solid pieces: long prisms with
   free end returns (§2.1); eddy currents, zero net current unless wired.
7. Cell size h is printed on every contract (1–5 mm). Anything thinner than a
   cell — skin depths, gaps, sheets — is smeared over a cell, and a moving
   conductor's eddy currents are slightly smeared along its motion. Air gaps
   and body clearances are at least one cell. Each contract is checked
   against a finely resolved reference (§8.1) so that smearing never changes
   a verdict.
8. Forces by Maxwell stress in the clearance around each body; the target is
   1 % for bodies wider than 8 cells, as measured by the force tests of §8.1.
9. Contacts and sparks per §2.7. Electrostatic spheres are point charges.
10. The step size is shown in the transport bar at all times, so a physicist
    can see when the bench is resolving a fast event and when it is not.
    The integrator loses a little energy from anything that oscillates; the
    amount is bounded and stated (§3.5).

## 3. Solver engineering

This section is deliberately concrete; the solver is the project's main risk.

### 3.1 Discretisation

- Uniform square cells of side h over the visible bench: **192 × 128** cells
  by default, **128 × 96** for machine contracts (§3.6).
- The room: 16 geometrically stretched cells on each side, first width 1.4 h,
  ratio 1.4, so each side adds Σ 1.4ᵏ h ≈ 760 h ≈ 4 bench widths and the room
  is ≈ 9 bench widths across. Totals: ≈ 224 × 160 ≈ **36 k nodes** (default),
  ≈ 160 × 128 ≈ **20 k nodes** (machines). The padding strips have cells of
  aspect ratio up to ~300; the smoother there is alternating line
  Gauss–Seidel (§3.3). The wall's effect on fields at the distances GAUSS
  and TWO UNITS use is measured and bounded by the curriculum suite (§8.2).
- **Bilinear (Q1) finite elements**: A at cell corners, 9-point stencil.
- **Material points.** Every material law is evaluated, and every history
  (hysteresis pin, conductor memory) stored, at *material points*: the 2 × 2
  Gauss points of each fixed cell, and the 4 × 4 samples of each body cell
  (§3.4). With P the bilinear interpolation from nodes to points and W the
  point weights (area × ℓ), B at a point is the exact gradient of the
  interpolated A there. Nothing is averaged to one value per cell before
  assembly, so the hourglass mode A = ξη keeps its energy everywhere (one
  value per cell would make it free). Display B is a cell average.
- Magnetic residual and conductor mass are assembled pointwise through P
  and W (§3.3); the conductor mass PᵀWP is consistent and symmetric. (A
  structured-quad discretisation, not FEMM's triangles; reference solutions
  come from external codes, §8.1.)

### 3.2 Iron, steel and hysteresis

- Anhysteretic curve: H_an(B) monotone, Fröhlich-type
  B = μ0H + Js·H/(a + |H|), tabulated and inverted once per material.
- Hysteresis: one **vector stop (elasto-plastic) element** per material
  point, B-driven: state p (a pinned B vector); if |B − p| > δ then
  p ← B − δ·unit(B − p). H = H_an(B) + h_c · (B − p)/δ. On a loop H swings by
  ±h_c around H_an: coercivity h_c, remanence where H_an(B) = h_c. The stop
  stores energy h_c|B − p|²/(2δ) and dissipates h_c·|Δp| when it slides; the
  ledger books the two separately (§3.9). The material tangent is symmetric
  positive definite. Steel: large h_c, small δ. Soft iron: small h_c.
  "Magnetize" sets p so that the material rests at remanence in a chosen
  direction. History (p) is committed only when a step is accepted.
- Rationale: Jiles–Atherton is ill-conditioned at large steps and Preisach is
  too costly per point; one stop element gives remanence, coercivity,
  self-excitation from remanence, demagnetization by reverse fields and loss
  per cycle, which are what the campaign needs. A physicist will see
  square-ish loops and no rich minor-loop structure; the manual says so. If
  loops look wrong in playtest, 2–3 weighted stop elements per point is the
  planned extension.
- Nonlinear solve: Newton with the tangent tensor ν_t = ∂H/∂B, line search,
  warm start by extrapolation from the last two steps. Expected 1–2 Newton
  iterations per step unsaturated, 3–5 in heavy saturation.

### 3.3 Field–circuit coupling

Unknowns per step: nodal A (vector **a**), winding currents i_w, solid-piece
voltages per metre u_k, and the circuit **x** (modified nodal analysis,
≤ ~300 unknowns with the cable ladder). k = #windings + #solid pieces ≲ 24.

With the step's BDF coefficient γ = α₀/Δt, history terms written h, and
G the discrete curl (B at the points = G a):

    F_A = Gᵀ W H(G a, p, …) + Σ_k σ P_kᵀ W_k (γ P_k a − h_k − u_k 1) − Σ_w C_w i_w = 0
    F_w = v_w(x) − R_w i_w − (γ λ_w − h_λw),      λ_w = C_wᵀ a,   C_w = ℓ c_w
    F_k = I_k(x) + σ 1ᵀ W_k (γ P_k a − h_k − u_k 1) / ℓ = 0      (I_k = 0 if isolated)
    F_x = circuit equations (cells, contacts, arcs, jars, cable) = 0

- The magnetic term is the full constitutive weak residual, H(B, pin,
  lamination history) at every material point. It is *not* K(a)·a: a
  magnetized steel bar with no current has H(0, p) = −h_c p/δ ≠ 0 and so
  makes its own field. K_t = Gᵀ W ν_t G is its derivative.
- P_k, W_k restrict P, W to the conducting points of piece k; h_k holds each
  point's own past values of A (§3.4), so a stationary conductor in a
  steady field of any shape carries exactly zero current.
- c_w is the winding's bundle-normalised load vector (±N/S per bundle,
  integrated over area) at the current pose; W carries the depth ℓ, so the
  winding source carries it too (C_w = ℓ c_w). B is then independent of ℓ,
  and linkage and energy scale with ℓ, as they must. S_k is piece k's area.
- h_λw is built from the winding's **stored** past linkages λ_w(tⁿ), λ_w(tⁿ⁻¹),
  each computed at its own pose. Speed EMF from moving windings is therefore
  included, because λ is differenced as a whole, geometry and all.
- h_k is the semi-Lagrangian history: A at the material's past positions.
- Scaling the winding rows by **+1/γ** and the solid rows by −ℓ/γ makes
  the field–coupling part of the Jacobian symmetric:
  `[[K_t + γσPᵀWP, −C], [−Cᵀ, D]]` with C = [C_w, σPᵀW1] and D the scaled
  winding/solid diagonal (−R_w/γ, σ1ᵀW_k1/γ), bordered by the circuit
  rows, which are not symmetric in general (cells, arcs). The implementation
  is checked against a finite-difference Jacobian (§8.1).

Solve: Newton on the full residual. Each Newton step's linear system is
solved by **FGMRES on the whole Jacobian**, right-preconditioned by a
block-triangular factor: a small dense LU of an approximate Schur complement
S̃ = D − Cᵀ (K_t + γσPᵀWP)⁻¹ C (augmented with the circuit block), then one
Galerkin-multigrid V-cycle for the field block (a block-elimination variant
with two V-cycles per iteration is kept if it needs fewer iterations). S̃ is
k × k and is the incremental inductance matrix seen by the circuit.

- S̃ costs k field solves to form. It is **cached**, not exact: a stale S̃
  costs FGMRES iterations, never accuracy, because convergence is always
  judged on the full residual.
- Refresh S̃ when FGMRES needs > 8 iterations, when γ changes (the step
  controller changes Δt in discrete factors and holds each for ≥ 5 steps),
  or when saturation changes K_t by > 5 % on iron cells.
- For rotors, S̃ is **tabulated by rotor angle** as it is computed (k × k per
  entry, so memory is trivial) and interpolated. A table belongs to one γ
  and one saturation state: it is cleared when γ changes and entries are
  rebuilt when K_t has moved > 5 % since they were formed. In steady running
  each angle is formed once per revolution and then reused; the first
  revolutions of a short deck run with a cold table, and the spike measures
  both (§10.1). Hit and rebuild rates are logged.
- Fixed-point splitting between field and circuit is rejected: it diverges
  for tightly coupled windings (Faraday's ring, transformers).

Multigrid: Galerkin coarse operators (R·A·P, bilinear transfer), which cope
with the 10³–10⁴ contrast of iron against air; symmetric Gauss–Seidel in the
bench, alternating line Gauss–Seidel in the stretched padding; 6 levels. The
preconditioner may run in Float32; a, residuals and the Krylov basis stay
Float64. Tolerances: relative residual 1e-7 on each block, absolute floor tied
to the deck's smallest instrument resolution.

### 3.4 Moving bodies

- Each body stores its material in its own frame as a 4 × 4 sub-sample per
  body cell. Every step it is rasterised into the world grid at its current
  pose: a world cell gets the occupancy-weighted mix of air and body samples.
  The mixing rule for reluctivity in part-filled cells is chosen by the
  stationary orientation-sweep test (§8.1, test 6); candidates are
  arithmetic μ, harmonic μ and their geometric mean.
- **Material state lives on the body samples** and rotates with the body: a
  magnetized needle keeps its magnetization as it turns; laminated iron's
  DB/Dt is differenced per sample in the body frame (§2.3). The world cell's
  residual and tangent are assembled from the samples' own B and H through
  P and W (§3.1), never from a cell-averaged H.
- **Semi-Lagrangian eddy currents**: each conducting material point
  remembers (P a) at its own position at the last two accepted steps. The
  history h_k enters through the same P and W as the current term (§3.3), so
  history and mass match point by point; nothing is cell-averaged. The field
  block stays K_t + γσPᵀWP (symmetric) for moving conductors too. Interpolation smears a moving conductor's
  currents slightly along its path; the size of that error is measured
  against resolved references (§8.1, tests 5 and 13), not assumed.
- Forces: **eggshell method** (Henrotte et al. 2004), a volume integral of
  the Maxwell stress against the gradient of a function that falls from 1 to
  0 across the body's clearance shell. Robust on a staircase grid; the same
  code serves needles, rotors and plungers. **Arkkio's** annulus average
  cross-checks full-turn rotors in debug builds.
- Mechanics: body angle/position and velocity advance with **the same
  variable-step BDF2** as everything else. Field and bodies are coupled by
  sub-iteration inside each step: a quasi-Newton (Broyden) update on the
  body unknowns (2 per body), each trial pose followed by a full
  field–circuit solve. The initial Jacobian uses ∂T/∂θ and ∂T/∂ω estimated
  from recent steps, so stiff electromagnetic damping (a light needle in a
  heavy copper damper) is treated implicitly. Converged when the scaled
  residuals of **both** BDF2 body equations (kinematic and momentum), with
  absolute tolerances, and the field–circuit residual are below tolerance;
  torque change is logged as a diagnostic only. Typically 1–2 iterations.

### 3.5 Time stepping and events

- **Variable-step BDF2** for the whole coupled system, restarted with one
  small backward-Euler step after every event. Step ratio limited to ≤ 2
  (variable-step BDF2 is zero-stable below 1 + √2); a step whose error
  estimate exceeds tolerance is rejected and retried at half size. All
  history (hysteresis pins, sample memories, linkages, arc state) is
  committed only on acceptance.
- Error estimate on winding currents, body angles and velocities, capacitor
  voltages and A over conductors. Range 1 μs – 100 ms; contracts may cap it.
- **Numerical damping** is bounded, not ignored. Per period of an undamped
  oscillation BDF2 loses ≈ 3.8 % amplitude (7.5 % energy) at 20 steps,
  ≈ 0.18 % (0.35 %) at 60 and ≈ 0.022 % (0.044 %) at 120, scaling as the
  cube of the step; over 10 periods at 60 steps that is 3.5 % of the energy,
  so a per-period floor is not a whole-deck bound. The controller enforces,
  per oscillator (period estimated from inertia and the measured ∂T/∂θ):
  ≥ 120 steps per period in Measure contracts, ≥ 60 in Standardize, ≥ 20 for
  electrical ringing in Build. The rule that matters is the one the suite
  checks (§8.2): the numerical bias of each contract's measured quantity
  (throw, swing period, decrement, settling time) over the actual deck
  duration, found by halving the step, is ≤ σ_max/3 or ≤ 1/3 of the
  tolerance.
- **Events** (contact opening/closing, arc strike/extinction, spark breakdown,
  commutator segment change, stop collision, key press) are located by
  bisection on their gap or threshold function to 1 % of the step, then
  restart.
- **Kinematic decks**: a test may hold a shaft at a prescribed speed with
  the client's dynamometer so that a machine reaches steady state in a few
  revolutions. The dynamometer's **signed** work is recorded: it may push
  within a revolution (a commutating motor's torque ripples), but a motor
  deck passes only if the motor's net mean shaft power covers the load and
  the dynamometer's net work over the measured revolutions is ≤ 0
  (§7.2, LATHE).

### 3.6 Performance budget

Estimates to be confirmed by the solver spike (§10.1); one core, plain JS on
Float64Array, in a Web Worker.

Cost of one step = Newton iterations × body sub-iterations × FGMRES
iterations × V-cycles per iteration × V-cycle cost, plus assembly.

| quantity | estimate |
|---|---|
| one V-cycle, 36 k nodes | ≈ 5 MFLOP, 2.5–5 ms in JS |
| assembly of residual and tangent (≈ 150 k material points) | ≈ 2–4 ms |
| quiet step (warm start, no saturation change): 1 × 1 × 2 × 1 | ≈ 7–15 ms |
| moving-body step, typical: 1–2 × 1 × 2–3 × 1 (worst listed 2 × 2 × 4 × 1.5) | ≈ 15–70 ms typical (≈ 130 ms worst, assembly included) |
| throughput, moving bodies | **15–30 steps/s at 36 k; 25–50 at 20 k** |

The spike (§10.1) replaces every line with measurements, including S̃
rebuilds and rejected steps. Wall time per deck, one worker per deck, at the
low and high ends of that throughput:

| class | step | steps per deck | wall time per deck |
|---|---|---|---|
| needles in Build/Standardize (DETECT, DEAD BEAT); 60 per period of 1–4 s, 5–10 s decks | 17–70 ms | 100–600 | 4–40 s |
| needles in Measure (THROW, GAUSS); 120 per period; sandbox, not Verify | 8–80 ms | 12–120 per sim-s | 0.4–8× slower than real time |
| induction transients (BELL), 2–4 events | 1 μs at events, ~1 ms between | 600–1200 | 20–80 s |
| SPARK interrupter at 20 k, 5 cycles | 1 μs–0.5 ms | ≈ 1500 | 30–60 s |
| machines at 20 k, 0.5 s held / 1.5 s from rest | 0.2–1 ms | ≈ 1000 / 3000 | 20–40 s / 60–120 s |
| STEP UP at 20 k, 60 per period of 40 Hz, 10 periods, switched on at the voltage peak (no inrush offset) | 0.4 ms | 600 | 12–24 s |
| CABLE (wiring layer + side-table instrument, no field solve) | 1–50 ms | — | a few s |

So machines run 40–80× slower than real time and needle instruments roughly
at real time. This is the
project's main performance risk (§11), and the reason machine decks are short
and held at speed. Further levers, in order: Verify runs each deck in its own
worker (no SharedArrayBuffer needed, so plain static hosting suffices);
Float32 multigrid; smoother/residual kernels in WASM SIMD (a committed `.wasm`
built by a script, so the site still has no build step); and, last, a polar
sub-grid for rotors with a sliding-band interface (accurate, costly to write).

### 3.7 The side table: fitted instruments

Accepted instruments used in later contracts are run on the side table as a
**fitted lumped model of the player's own bench build**, not re-solved on the
field grid:

    J θ'' + c(θ) θ' + κ_f(θ) + B_E·g(θ) = G(θ) i + τ_noise
    L di/dt + R(T) i + G(θ) θ' = v

- Environmental inputs are explicit: the restoring torque splits into a
  fibre/spring part κ_f(θ) and an Earth part linear in the town's field
  (identified by re-solving the bench at two Earth fields; valid because a
  galvanometer's steel is used far below saturation); resistances follow
  temperature. G, κ_f, g, c are tabulated over the operating range, and the
  eddy-damper time constant is one extra state.
- Every winding and key of the instrument stays a terminal, so a switchable
  damping coil remains switchable on the side table.
- The fit runs once, at acceptance, from an identification schedule (steps,
  chirp, ballistic pulses) on the full bench at two towns and two
  temperatures. It records its fit error and its **validity domain** (angle,
  current, field, temperature range) on the instrument card. The model is
  passive by construction (c ≥ 0, symmetric electromechanical coupling).
- Outside its domain, or when the player asks, the instrument runs on the
  bench at full fidelity.

This is what makes CABLE, GAUSS and TWO UNITS run at interactive speed, and
it is the Zinc analogue of MACHINE EPSILON's library routines.

### 3.8 Determinism

The engine is deterministic for a given seed in one browser. JS `Math.exp`,
`Math.log` etc. are not guaranteed identical across engines, so results may
differ in the last bits between browsers; chaotic events (arc timing) can
amplify that. Pass/fail and scores therefore carry margins (§8.2), and scores
are shown to 3 significant figures. Transcendental functions in material laws
are implemented in-engine (polynomial/table) to shrink the gap.

### 3.9 The energy ledger

Every accepted step books energy as a **signed balance** over explicit
ports and sinks, each from its own physical formula:

- sources (signed): cells (chemical), thermopiles (heat drawn from the hot
  bath), the electrostatic machine, dynamometers and shafts, the prescribed
  Earth field at the room's wall as it drifts (boundary work), and the
  tremor torque on needles (τ_noise dθ);
- sinks: Joule heat per winding/coil/solid piece/contact, lamination loss,
  hysteresis dissipation (stop sliding), arcs and sparks, pivot friction,
  air drag, the client's loads;
- stores: magnetic field, stop elements, jars, cable, kinetic, springs and
  fibres.

The **imbalance** (sources − sinks − Δstores) is normalised by the larger of
the deck's total source throughput and the peak energy of the motion *above
its settled state* (field and kinetic energy relative to the rest state, not
the background energy of Earth's field and permanent magnets, which would
hide the loss of a small oscillation). Its magnitude must stay below 0.5 % on
Measure and Standardize decks and 3 % on machine decks (§8.1). The
imbalance is *not* labelled numerical damping: on ringdown tests the known
BDF2 loss (§3.5) is predicted and subtracted, and what remains must be
small; an unexplained remainder is treated as a bug. The ledger is a developer and verification tool. On the score
card of a Build or Standardize contract the player sees it grouped by
category (cells, copper heat, iron loss, sparks, work done); it is never
shown live and never in Measure contracts (§5.6).

## 4. Instruments and views

### 4.1 From the start

- **Compass probes** (up to 8): tiny test needles showing local B direction,
  lagging slightly. They do not disturb the field (declared).
- **Iron filings**: "tap the board" computes a line-integral-convolution
  texture of the field direction, dense where |B| is strong, random where
  weak. It is a snapshot: as the field changes after the tap, the texture
  smears in proportion to the change and does not update until tapped again.
- **Electroscope**: on any wiring node; leaf divergence shows |V| from ~50 V
  to ~5 kV, no sign, no scale.
- **Your needles** (from DETECT on): any needle body is an instrument.
  Its reading is the needle angle on a printed scale (eye: 0.1 division), or,
  with a mirror attached, lamp and scale at a chosen distance.
- **Recording drum**: any needle with a pen draws its angle against time.
- **The client's inspector**: shows the acceptance quantity of the current
  deck (rpm, spark length, bell struck or not) as the client measures it.

### 4.2 Earned

- **Lines of force** (after 2.4 LINES): live contours of A at a fixed step
  ΔA. Because flux between neighbouring lines is ΔA·ℓ, line density *is* flux
  density, lines never cross, and the number of lines a moving wire cuts per
  second is its EMF. This is Faraday's picture, exactly, in 2-D. ΔA is fixed
  within a contract but **never stated**, and differs between contracts by an
  unstated factor, as Faraday's lines were relative. A player who calibrates
  the lines against their own search coil has built a legitimate magnetometer
  by measurement, and that route is accepted wherever it works.
- **Kymograph sweep** and **scale calibration tables** come with the
  instruments that earn them (DEAD BEAT, THROW).

There is no colour map of |B|, of current density, or of temperature, at any
point in the campaign. A developer view exists behind `?dev`.

## 5. Contract verbs and scoring

### 5.1 Build

The client's tests (decks) run the player's bench and wiring through a
timeline (key presses, loads, shaft speeds, towns, seasons). Pass/fail per
deck. Scored on:

- **ZINC** — mg of zinc dissolved over all decks (0.339 mg/C per cell),
  shown after Verify only (§5.6). In
  engine-driven contracts the column reads **COAL**: shaft work converted at
  the period's steam-engine duty (stated on the card). The same column thus
  makes Joule's 1841 comparison concrete: on LATHE the card shows your zinc
  against the coal the mill's engine would burn for the same work, at stated
  prices.
- **COPPER** — g, windings (incl. end turns), solid copper, wiring traces.
- **IRON** — g, soft iron and steel.

### 5.2 Measure

The client sends a **consignment**: n ≥ 3 sealed objects (three spools,
three jars, the four gaps of one magnet, three stations of the Magnetic
Union), each with a hidden value drawn from the save seed and the
consignment number. The player experiments freely, then submits, for every
object at once, **value ± σᵢ** (1σ, the part of the error private to that
object) and optionally one **shared σ_s** (1σ, the part common to all of
them: the same cell, standard, calibration or magnet). The card says which
objects may share errors; TWO UNITS allows one shared σ per unit system.

- **Coordinates**: all scoring is done on logarithms. The player states a
  value x̂ and a relative error; the residual is e = ln x̂ − ln truth (not
  divided by anything), and σ is the stated relative error (σ = 0.02 for
  "± 2 %"). Relative errors are what the
  period's measurers stated and what an algebra-level player can reason
  about. The submission defines Σ = diag(σᵢ²) + σ_s²·11ᵀ in these
  coordinates.
- **Accepted** when every √(σᵢ² + σ_s²) ≤ σ_max and eᵀΣ⁻¹e ≤ the 99 % point
  of χ²ₙ (11.34 for n = 3). The 99 % is nominal: it holds when the player's
  errors are close to Gaussian in log coordinates with covariance Σ. Shared
  errors left out of σ_s, or heavy-tailed mistakes, make a player fail more
  often, and the memos say so in plain words. The suite measures the actual
  acceptance rate of every supported procedure on fresh seeds (§8.2).
- A submission, accepted or not, **retires the consignment**: the next one
  has fresh values. A rejection says only "outside your stated errors" (no
  object, no direction). Resubmission and binary search do not pay.
- **Acceptance** (progress) and **score** (histogram) are separate. The
  score is a proper scoring rule over **every** consignment the player has
  submitted, accepted or not: the Gaussian log score, shown as an
  *effective σ*,
  σ_eff = exp( mean over consignments of [ ½ ln det Σ + ½ eᵀΣ⁻¹e ] / n − ½ ).
  (Standardised residuals eᵢ/σᵢ appear only in diagnostics.)
  For an honest player σ_eff tends to (det Σ)^(1/2n), their stated error
  for independent objects; halving every σ below the truth makes σ_eff
  tend to e^1.5/2 ≈ 2.2× worse; overstating it costs too. Fishing with
  understated errors across many consignments therefore lowers the score,
  however many are eventually accepted.
- Truths are **never revealed**. After acceptance each object is marked
  only "within 1σ / 2σ / 3σ". Constants that later contracts reuse (the home
  town's Earth field) are not among the consignment's objects at all: GAUSS
  is scored on three other stations, and the home value enters the side
  table as the player's own measurement ± σ.
- The consignment counter lives in the save. Export/import could replay a
  consignment; the game prevents this in the ordinary UI and does not try to
  defeat a determined player.
- σ_max is ≥ 3× the bench's own discretisation bias for that quantity,
  measured by the curriculum suite (§8.2), so a careful player is never
  defeated by the solver.
- **Classify** contracts (BALANCE) use the same consignments with
  categorical answers (BALANCE: a position or none, *and* spring or no
  spring, per box): accepted when every answer in the consignment is right
  (including "nothing there"); scored by the fraction of answers right over
  every consignment submitted. The suite validates classify contracts by
  their own branch: the intended procedure's error rate per answer over
  fresh seeds, false positives on empty boxes included.

### 5.3 Diagnose

The client's machine, with one fault drawn per save from a list. The player
may measure anything, edit the bench and wiring, and start the machine. Score:
**CHANGES** (grams of copper and iron added or removed, plus wiring edits) and
**STARTS** (each start of the machine is "a day at the mill"). The card fixes
what the client will not change (shaft speed, lamp, field iron); any repair
within those constraints that passes the tests is accepted, even when it is
not the fix for the fault that was drawn.

### 5.4 Standardize

A device must hold its value across a declared range of conditions (seasons
−2…28 °C, towns with different B_E, cells of different age). Score: worst-case
**DRIFT** across decks, then COPPER and IRON.

### 5.5 Histograms

As in the Zachtronics games, each figure is shown against a histogram. There
is no server, so the histograms come from a shipped register
(`data/register.json`) of real accepted designs: the reference solutions plus
playtesters' designs, labelled "N = 23 designs" with N as it is. Never
synthetic. The player's own saved slots are marked on it.

### 5.6 Observables

Every number the UI shows is a potential instrument, so each contract
declares what is visible (`views` in §7.1). Defaults:

- Live, always: the player's own instruments (§4.1), the client's inspector
  for Build decks, sim time and step size.
- After a Verify, Build and Standardize only: ZINC/COAL, COPPER, IRON, DRIFT,
  the grouped energy ledger.
- Measure contracts: COPPER and IRON of the apparatus only; no ZINC, no
  ledger, no inspector reading of the hidden quantity.
- Never: currents, voltages, fields, temperatures or energies as numbers.
  The full ledger and fields are in the developer view (`?dev`) and the test
  suite.

The curriculum suite's Measure procedures (§8.2) use exactly what the
ordinary UI exposes, so a leak shows up as a robot procedure that is too
good.

## 6. Screen

One screen. Dark walnut bench, ink linework, copper/iron/steel in muted
period tones, ⊙ ⊗ glyphs drawn per cell when zoomed. Original look.

```
+------------------+------------------------------------------+------------------+
| CONTRACT         | BENCH (top view, cell h printed)         | INSTRUMENTS      |
| client, year     |  layers: [bench] [wiring] [bodies]       | scales / mirrors |
| brief            |  palette: iron steel copper brass wood   | electroscopes    |
| acceptance test  |           ⊙ ⊗ (gauge)  magnetize ↗       | recording drum   |
| memos (opt-in)   |  overlays: probes · filings (tap) ·      | inspector        |
| side table       |            lines of force (earned)       |                  |
|  (your instr.)   |  windings, bodies, clearance shown       | REPORT (Measure) |
| drawer (parts)   |  sparks drawn where they happen          | value ± σ        |
+------------------+------------------------------------------+------------------+
| ⏮ ▶ ⏩  t 1.204 s  ×0.05  dt 0.4 ms | decks ● ● ✗ ○ | ZINC —  COPPER 212 g  IRON 880 g   |
+--------------------------------------------------------------------------------+
```

- **Run / Fast / Step**; time lens shows sim-time rate; a scrubber replays
  the last run from stored frames. **Verify** runs all decks (in parallel
  workers) and opens the score card: figures, histograms, the society's
  reference figures, saved slots side by side, and the grouped energy
  ledger (§5.6). ZINC appears in the bottom bar only after a Verify.
- A failing deck is selected automatically for replay.
- Editing stops the run. Three save slots per contract; save in
  localStorage with JSON export/import.
- Manual: in-fiction, materials and parts with their stated properties,
  constants (μ0 only), the bench's laws (§2.11). Memos accumulate.
- Contract select: a wall chart of chapters; lines show which instruments
  feed which contracts; stale results are marked (§7.4).

## 7. Contracts

### 7.1 Definition format

```js
export default {
  id: 'dead-beat', chapter: 2, order: 2, verb: 'standardize',
  title: 'DEAD BEAT', year: 1838,
  brief: `…html…`, memos: ['…', '…', '…'],
  bench: { cols: 192, rows: 128, h: 1e-3, depth: 0.05 },
  supplied: { cells: […], parts: […], locked: true },   // client objects
  palette: ['iron', 'steel', 'copper', 'brass', 'wood', 'wire'],
  drawer: ['daniell', 'key', 'mercury-cup', 'coil-gs', 'fibre'],
  library: ['needle-1'],                    // side-table instruments allowed
  views: ['probes', 'filings', 'drum'],     // what the UI may show (§5.6)
  fixed: ['shaft speed', 'lamp'],           // what the player may not change
  hidden(rng, consignment) { return { … }; },   // per-save truth
  decks(rng, hidden) { return [ { name, town, season, timeline }, … ]; },
  *driver(ctx, deck) { … },                 // presses keys, sets loads, reads
  check(deck, record) { return { ok, figure, message }; },
  measure: null | { objects: 3, quantity, unit, sigmaMax, shared: ['…'] }
         | { objects: 3, classify: { position: ['none', 'p1', …, 'p6'],
                                      spring: ['no', 'yes'] } },
  par: { zinc, copper, iron } | { sigma } | { drift } | { changes, starts },
  solutions: {                              // curriculum suite only
    intended: 'solutions/dead-beat/intended.json',
    naive:    { file: '…', expect: 'fail', failsOn: 'Edinburgh, winter' },
    alt:      [ … ],
  },
};
```

### 7.2 Campaign

Each line: contract — verb — what is asked — what the tests force.
(★ = optional; never gates.)

**Chapter I · Needle (1820–1827)**

- 1.1 DETECT (1820) — Build — "Show whether current flows in this line": the
  needle must deflect ≥ 5° for the smallest deck current. A straight wire past
  a compass works for the large deck only — **many turns around the needle**
  (Schweigger's multiplier). Accepted needle → *Needle No. 1*.
- 1.2 ASTATIC (1825) — Build — 100× smaller current, three towns, and the
  porter's iron trolley passing the door. Nobili stacked two needles on one
  vertical axis; the prism world cannot stack, so the planar form is the
  intended one: **two opposite magnets on one rigid brass arm, side by side,
  the coil around only one**, plus a weak fibre for a stable rest. Earth's
  uniform field nearly cancels; the trolley's field is not uniform, so the
  deck sets the trolley far enough off that its gradient across the arm is
  small, and the suite verifies the smallest deck current against trolley,
  magnet mismatch (±5 %) and the stability of the rest position.
- 1.3 OHM (1826) — Measure — the resistance of the client's spool as a
  length of the supplied reference wire, σ_max 2 %. The Voltaic cells sag
  while you read — **a steady source** (the thermopile, as Ohm found) or **a
  null method** whose answer does not depend on the source.
- 1.4 STANDARD (1862) — Standardize — a coil equal to the Society's unit at
  15 °C (±0.1 %) that stays within 0.1 % from −2 to 28 °C, read with a small
  bridge current. Every metal drifts the same way — **a negative-coefficient
  carbon rod in series**, in the ratio its (hidden) coefficient requires, and
  a reading current small enough not to warm it. Accepted coil → *the
  standard*.

**Chapter II · Induction (1831–1853)**

- 2.1 BELL (1831) — Build — strike the client's bell in the next room; the
  bell's circuit contains no cell and **shares no conductor** with the
  player's battery circuit (checked on the netlist). Two air-core coils give
  too small a pulse —
  **an iron ring** linking both coils; **breaking** the key gives the bigger
  kick.
- 2.2 DEAD BEAT (1838) — Standardize — the needle instrument must settle to 1 %
  within 2 s of any step and read within 2 % in all three towns. A plain
  needle rings for a minute; an air vane barely helps; a tangent-type
  instrument's constant moves with the town — **a copper damper around the
  needle** and **a restoring torque that is not Earth's** (fibre or astatic
  pair). Accepted → *Needle No. 2*.
- 2.3 THROW (1840s) — Measure — the charge of three of the client's Leyden
  jars, σ_max 3 %. **Protocol** (on the card): the client's stand charges a
  jar to the same hidden voltage (± 0.2 %) each time; its discharge key
  connects the jar to the player's terminals for exactly 0.5 s and then
  disconnects it. "Charge" is the charge on the jar's foils at release
  (C_fast·V₀); the absorbed residue, which seeps back over minutes, is
  excluded. The suite certifies, for each offered route's circuit
  (resistance, inductance and any added capacitance), that the fast charge
  left on the jar at 0.5 s and the absorption current within the window are
  each < σ_max/10; the card warns that the jar must be fully emptied in the
  window, and a player circuit that rings or stores charge is the player's
  error to find. The obvious reading — the first swing
  of Needle No. 2, times its steady calibration — is biased by the damping
  that 2.2 demanded. Sound routes, each required to **pass** the suite: **a
  long-period, undamped needle** read by its first swing (or damping that
  can be switched off: a shorted coil with a key), with a correction for
  its small residual decay; or the **area under the drum trace** of a damped
  needle from rest to rest, GQ = κ∫θ dt + c(θ_end − θ_start), which does
  not depend on damping, valid while the swing stays within the needle's
  linear range (the card's scale marks it). Pivot friction adds a term
  τ_C∫sgn(θ̇)dt; a fibre suspension has none, which is one reason to use one,
  and the suite bounds the term for jewelled pivots. All need a calibration from a known steady
  current (the standard × a Daniell cell). The conflict with 2.2 is
  designed: what made Needle No. 2 good makes its first swing wrong.
  Accepted → *Needle No. 3*.
- 2.4 LINES (1851) — Measure — the flux through each of the four gaps of the
  client's magnet (one consignment, four objects) — **a search coil** flipped
  or snatched, read ballistically.
  What the player measures is literally the difference of A between the two
  sides of the coil. Unlocks the **lines of force** view.
- 2.5 SPARK (1851) — Build — at least 5 sparks across 5 mm (then 8 mm) in
  0.5 s from two Daniell cells, with the client's key held down throughout
  (no switching from outside). A closed iron core saturates at small current
  and stores little;
  **energy lives in the air gap** — an open core (a bundle of iron wires: a
  lamination), many-turn secondary, a self-acting interrupter (an armature
  on a contact pair), and **a condenser across the interrupter**.

**Chapter III · Engines (1834–1867)**

- 3.1 LATHE (1838) — Build — turn the client's lathe at 300 rpm against its
  load and start it from rest (second deck); ZINC per minute is the score.
  On the held deck the client's dynamometer holds 300 rpm and records its
  signed work (§3.5): the deck passes only if the motor's net mean shaft
  power ≥ load torque × speed and the dynamometer put in no net energy. Emerges: rotor, poles, commutator, brushes, back-EMF.
  **Armature reaction** drags the neutral plane, so brushes set on the
  geometric axis arc and burn through their wear budget — **shift the brush
  rocker**. The ZINC/power tension is Jacobi's: most power at half the
  battery's EMF, least zinc near all of it. The card compares your zinc
  with coal.
- 3.2 BUILD-UP (1866) — Build — light the arc lamp from the client's steam
  shaft with **no cell anywhere**; the field iron arrives with weak remanence
  of random sign. The palette has no steel and the lodestone is not on the
  bench, so no permanent magnet can be made (a magneto would otherwise be a
  sound answer, and the lamp's power is set above what the supplied field
  iron's remanence alone can drive). **Self-excitation**: field winding fed
  from the machine's own output, wound so that it adds to the remanence for
  the given rotation.
- 3.3 WON'T BUILD (1867) — Diagnose — a dynamo that will not excite. One fault
  per save from: field reversed; field circuit resistance above critical;
  brushes in the wrong neutral; remanence lost (flash the field from a cell);
  pulley slipping (shaft below critical speed); a shorted turn (a hot spot).
  The shaft speed, lamp and field iron are fixed; any repair within that
  passes (e.g. lowering field resistance to cure a slipping pulley) is
  accepted. Fewest CHANGES and STARTS.

**Chapter IV · Absolute (1832–1858)**

- 4.1 CABLE (1858) — Build — send the client's message across the Atlantic
  cable (decks at 1000, 2000, 3000 km) at a stated rate with no misread
  symbols, and the cable must survive. A large induction-coil pulse reads
  fast on the short deck and **breaks down the insulation** on the long one
  (the cable's flaws are hidden per save). The long deck is 9× slower, not 3×
  — **arrival time grows as length squared** — so the player needs a
  **sensitive receiving instrument at low voltage** (their own, from the side
  table) and **curbing**: each symbol's sending pattern (an editor of
  +V / −V / 0 durations) sharpened with a reverse pulse.
- 4.2 GAUSS (1832) — Measure — the horizontal Earth field at three stations
  of the Magnetic Union (one consignment), in μT, σ_max 1 %, using a ruler, a
  clock, a balance and a steel bar; then the same at home, unscored, for the
  side table. **Swing
  period** gives magnet × field; **deflection at a distance** gives magnet ÷
  field; the player must find the distance law (1/r², §2.1) from the data.
  The stove, the drift (§2.10) and the room's walls (bounded by the suite)
  set the error. Home value ± σ → used downstream.
- 4.3 TWO UNITS (1856) — Measure — the charge (as defined in THROW) of
  three of the client's jars in two units, each defined on the card
  mechanically and without constants:
  *es unit*: equal charges on two small spheres 1 m apart repel with 1 N;
  *em unit*: the charge carried in 1 s by a current that, in each of two long
  parallel wires 1 m apart, attracts with 2 N per metre.
  Report both for each jar (six scored values), and their ratio (asked,
  not scored: it is the same for every save). Supplied: the Coulomb torsion balance, brass
  spheres of known radius, the electrostatic machine; the player's ballistic
  galvanometer, standard and Earth field (or a current balance of two
  bundles, which the 2-D bench makes natural). **The ratio comes out near
  3 × 10⁸, with units of a speed.** Nothing says so. After acceptance a
  newspaper clipping appears on the pinboard: Fizeau's 1849 toothed-wheel
  figure, 313,000 km per second. No comment.

**Epilogue · Alternating (1881–1888)**

- 5.1 STEP UP (1885) — Build — from the client's 100 V, 40 Hz alternator,
  light the client's lamps 2 km away through thin line wire: each lamp (fixed
  resistance) must get ≥ 95 V, and lamp power ÷ alternator power ≥ 90 %
  (both real power, averaged over the last 5 periods); COAL, COPPER, IRON.
  Solid-core and air-core designs must fail with margin, verified against a
  resolved reference (§8.1 test 13), since solid iron's skin depth
  (≈ 0.8 mm at 40 Hz) is below a cell. Solid cores cook (eddies), open cores draw a huge magnetizing current —
  **closed, laminated cores**: the opposite of SPARK, where the gap was the
  point. Hysteresis loss shows in COAL.
- 5.2 DRUM (1888) — Build — turn the client's copper drum, touching nothing,
  from a two-phase supply; decks at held speeds and one from rest. One phase
  gives a pulsating field and no starting torque — **two windings at right
  angles fed in quadrature: a rotating field**; the drum slips behind it.
- 5.3 ★ BALANCE (1881) — Measure (classify, §5.2) — for each of three sealed
  sandboxes (a model of a patient), say which of 6 positions holds the lead
  bullet, or none, and whether a steel bedspring lies under it. In the prism
  world the bullet is a lead rod 8 mm across and the spring a row of steel
  wire sections; the card says so. Supplied: an interrupter (≈ 500 Hz,
  lead's skin depth ≈ 10 mm), a telephone idealised as hearing the
  amplitude of the 500 Hz fundamental only (declared on the card: a
  fundamental-amplitude projection over the last 20 periods, not a real
  diaphragm), so the interrupter's harmonics are not heard and two real
  trims can null the one complex component, a slide-wire
  (resistive) trim and a sliding-coil (inductive) trim with readable scales,
  and a probe the player moves along the sandbox. **Two balanced coil
  pairs** nulled on an empty box; at each position the player re-nulls and
  reads both trims. Lead's response at this frequency is mostly resistive
  with a small *decrease* of inductance; this steel's is dominated by its
  magnetization, an *increase* (true for the stated sizes and frequency, not
  a general law; the suite demonstrates separability on blank, lead-only,
  steel-only and combined boxes at every position with noise). Bell failed
  in 1881 because of the bedspring; the player need not.

Contracts unlock chapter by chapter; within a chapter, any contract once the
previous non-★ one is accepted or requisitioned.

### 7.3 Constants and units on the card

The manual gives μ0 = 4π × 10⁻⁷ N/A² as the definition of the ampere, and
nothing else electrical. ε0 is hidden; c is never written. Material and part
properties are stated as the period would have stated them (a cell's EMF to
two figures, a fibre's stiffness class), never to the precision of the hidden
truth.

### 7.4 Library, staleness, no dead ends

- Accepted instruments (*Needle No. 1*, *No. 2*, …, search coils, each
  renameable), *the standard*, and measured constants (your home B_E ± σ) go
  on the side table; later contracts list which they allow.
- Improving an instrument and re-accepting it marks downstream results stale
  until re-verified; the wall chart shows it.
- Any contract may be **requisitioned**: marked skipped, the Society's
  reference instrument or value goes on the side table (with its own stated σ),
  and the next contract opens.

### 7.5 Memos

Two or three per contract from the foreman, closed by default, progressively
stronger: the first restates what the failing deck shows; the last
describes the idea in a sentence, in plain words, without its textbook name.
Opening a memo is recorded on the card, no penalty. Measure contracts' memos
also teach the error bar: repeat, average, the spread of means.

## 8. Verification

### 8.1 Physics tests (`node --test`, engine has no DOM)

Each against an analytic result or a stored reference from **GetDP/ONELAB**
or **FEMM** (pre-built tools, run offline by `tools/reference/`; their outputs
are committed JSON):

1. Line current in air: B = μ0I/2πr within 1 % for r ≥ 4 cells; wall
   effect of the room bounded at the distances GAUSS and TWO UNITS use.
2. Linear iron cylinder in a uniform field: interior field 2μ/(μ+μ0)·B0.
3. C-core with gap, saturating: flux vs GetDP within 2 %.
4. Eddy currents: field diffusing into a copper cylinder after a step
   (Bessel series); slab loss vs frequency where the skin depth is ≥ 2 cells,
   and the measured error where it is not.
5. Moving conductor: torque on a rotating copper cylinder in a transverse
   field vs the analytic 2-D result over the range of magnetic Reynolds
   numbers the contracts use; slip–torque curve of a DRUM-like geometry vs a
   finely resolved GetDP reference.
6. **Spurious torque, stationary**: a linear, non-conducting, non-hysteretic
   iron cylinder held at a sweep of angles and sub-cell offsets in a uniform
   field must show < 1 % of the contract's rated torque. Selects the
   part-filled-cell mixing rule (§3.4). (A conducting or hysteretic cylinder
   *rotating* in a field has real drag; that is test 5's business.)
7. **Forces**: nonzero forces and torques (iron plunger in a gapped core,
   needle in a coil, two parallel bundles) vs GetDP across gap widths, h and
   sub-cell offsets; backs the 1 % target of §2.11 item 8.
8. Hysteresis: closed steel ring: remanence and coercivity equal the
   parameters; loop area equals booked dissipation; stored stop energy
   returned on unloading.
9. Lamination frame: a laminated sheet rotating in a steady field heats;
   laminated iron turning with a rotating field does not; torque and energy
   agree with the booked loss.
10. Circuits: RLC ring (frequency; BDF2 decay within the bound of §3.5);
    cable step response vs the erfc solution; L² scaling.
11. Field–circuit: two coupled windings, mutual inductance vs GetDP; speed
    EMF of a winding on a moving body vs the rate of change of its linkage;
    energy delivered to a load from a collapsing field.
12. **Numerical loss** (§3.9) < 0.5 % of throughput on every Measure and
    Standardize deck, < 3 % on machine decks.
13. **Resolved-reference verdicts**: for every contract whose verdict rests on
    a smeared quantity (eddy loss in solid iron, moving-conductor torque,
    damping), the intended and naive designs are re-run at h/4 (offline, or in
    GetDP) and must keep their pass/fail verdicts with the margins of §8.2.
14. Side-table models: fitted vs full bench on held-out drives **and held-out
    towns, temperatures and loads**; throw error < 1 %, settling time < 3 %;
    passivity checked.
15. Determinism: same seed, same figures (within the margin of §3.8) in
    Chrome and Firefox (headless).
16. **Discretisation consistency**: the full coupled Jacobian matches finite
    differences; an unpowered magnetized steel bar makes the right external
    field; a stationary conductor in a steady affine A carries zero current;
    the hourglass mode A = ξη has positive energy in fixed and body cells.
17. **Depth scaling**: changing ℓ leaves B unchanged and scales linkage and
    magnetic energy by ℓ.
18. **Body integrator**: constant-torque motion matches the exact BDF2
    solution; a light needle in a heavy damper converges without
    oscillation; ringdown amplitude, period and energy over a whole deck
    match the bounds of §3.5.

### 8.2 Curriculum suite

As in MACHINE EPSILON: every contract lists intended, naive and alternative
solutions as save files. Intended must pass every deck with margin (figure at
most 70 % of the limit); naive must fail on the declared deck; `par` equals
the intended figures. For Measure contracts, the "solution" is a scripted
procedure (a robot experimenter that sees only what the ordinary UI shows,
§5.6) run over 50 seeds: the intended procedure must recover the truth within
σ_max/3 bias, and its consignments must be accepted at ≥ 95 % (the χ² rule);
the naive procedure must be biased by > 2σ_max (e.g. OHM with a polarizing
cell; THROW read by the first swing of a damped needle with the undamped
formula, period factor included: Q = (T/2π)·(i per radian)·θ₁); listed alternatives
(THROW's drum-area route) must also pass if the card offers them, and
are otherwise recorded. Each Measure suite also fits the intended
procedure's error model (private and shared parts) and checks that the χ²
gate accepts it at ≥ 95 % with the σ_s the procedure would honestly
declare. A scoring regression test feeds synthetic Gaussian submissions
through the gate and the score: acceptance must sit at the nominal 99 %, and
expected log loss must be lowest at the true σ. For Diagnose,
each fault in the list must be fixable within the par CHANGES under the
card's fixed constraints. Each Build contract also lists **adversarial
fixtures** that must fail (a disconnected rotor on the dynamometer deck, a
galvanic link to the bell, one manual interrupted spark, a lightly loaded
STEP UP line). A contract does not ship until all of this holds.

### 8.3 Performance tests

The spike benches (§10.1) run headless in CI-like scripts and fail if
throughput falls more than 20 % below the recorded figure.

### 8.4 Playtests

Discovery and fun can only be judged by people. The vertical slice is played
by the two intended audiences — a trained physicist and an algebra-level
player — separately, with observation notes: time per contract, memos opened,
first moment of understanding, where they quit.

## 9. Code layout

```
index.html
src/engine/grid.js        room + bench mesh, stretched padding, rasteriser
src/engine/materials.js   B–H curves, stop hysteresis, σ, densities, coefficients
src/engine/fem.js         Q1 assembly (2×2 Gauss), tangent tensors, lumped σ
src/engine/mg.js          Galerkin multigrid (point + line smoothers), FGMRES
src/engine/circuit.js     MNA, cells, contacts/arcs, jars, cable ladder, loads
src/engine/couple.js      coupled residual/Jacobian, Schur preconditioner, S̃ cache
src/engine/bodies.js      rigid bodies, samples, semi-Lagrangian memory, eggshell forces
src/engine/step.js        BDF2 controller, events, kinematic decks, ledger
src/engine/rom.js         side-table model identification and runtime
src/engine/noise.js       seeded RNG, hidden truth, drift and tremor
src/engine/worker.js      Web Worker entry (one deck per worker)
src/contracts/chN-*.js    contract definitions; src/contracts/index.js
src/ui/*.js               bench editor, wiring editor, instruments, filings (LIC),
                          lines of force (marching squares), transport, score card
data/register.json        histogram register (real designs only)
solutions/<contract>/*.json
tools/reference/          GetDP / FEMM scripts → test/reference/*.json
wasm/                     optional kernels: source + committed .wasm
test/*.test.js            physics tests, curriculum suite, perf benches
```

Plain ES modules and module workers; the engine runs under node unchanged.
No framework. Canvas 2-D for the bench (WebGL only if filings/lines need it).

## 10. Build order

### 10.1 Solver spike (go/no-go first)

Field + circuit + bodies, plain JS, in a worker: a needle in a coil with a
copper damper (36 k nodes), and a 4-pole rotor with a commutator held at
300 rpm (20 k nodes). Run the tests of §8.1 items 1, 2, 4, 5, 6, 10 and 12.
Gate on **whole-deck latency at validated accuracy**, including S̃ refreshes,
rejected steps, event location and four decks in four workers at once, on
the reference machine (the developer's laptop; current Chromium and Firefox):

- **Go** if a DEAD BEAT deck (10 s simulated) completes in ≤ 30 s, a LATHE
  held-speed deck (0.5 s simulated, commutation resolved, cold S̃ table) in
  ≤ 40 s, and the tests pass. Report each multiplier of the §3.6 cost
  formula separately.
- Otherwise apply the levers of §3.6 in order and re-measure before any UI
  work. If the LATHE deck still exceeds 90 s, Chapter III is redesigned
  (slower machines, fewer segments, or the polar rotor sub-grid) before it
  is written.

### 10.2 Vertical slice: three contracts

Engine (full), bench and wiring editors, instruments of §4.1, score card,
side table, and:

1. **1.1 DETECT** (Build) — needle, coil, Earth's field, magnetized steel,
   Needle No. 1 onto the side table. Tests the editor's learnability and
   the windings/bodies basics.
2. **2.2 DEAD BEAT** (Standardize) — eddy currents in a solid conductor around
   a moving body, the stiff damping coupling (§3.4), towns, instrument upgrade
   and staleness. Hardest engine path in the slice.
3. **2.3 THROW** (Measure) — consignments, value ± σ submission and the χ²
   rule, Leyden jars with leakage and absorption, ballistic reading on a
   fitted side-table model (§3.7) or the bench, and the designed conflict
   with DEAD BEAT. The resistance standard comes from the Society (1.4
   requisitioned), so the slice also exercises requisition.

The slice covers three of the four verbs, both layers, hysteresis, eddies,
moving bodies, the side table and the Measure scoring rule. BELL (the most
immediately charming contract) is the first one after the slice; SPARK and
LATHE are the next engine risks (events, commutation).

Success criteria for the slice playtest: each player solves each contract
without outside help in under 45 minutes, and can say afterwards, in their own
words, why the first swing of the DEAD BEAT needle misreads a jar's charge.

### 10.3 Then

Chapters I–II complete; machines (Chapter III, after re-measuring
performance); Chapter IV; epilogue; manual and memos; register from playtests.

## 11. Open risks

1. **Machine-contract speed.** Commutation needs sub-ms steps; at the
   estimated 25–50 steps/s on 20 k nodes, machines run 40–80× slower than
   real time (§3.6). Short held-speed decks, parallel workers and WASM are the
   plan; the polar rotor sub-grid is the expensive fallback; the §10.1 gate
   decides before Chapter III is written.
2. **Moving iron on a fixed grid.** Staircasing gives cogging-like torque
   ripple. The mixing rule and the eggshell force must pass tests 6–7; if
   not, rotors move to a polar sub-grid.
3. **Stiff electromagnetic damping** of light bodies. The quasi-Newton body
   coupling (§3.4) must stay robust when the damper saturates or the body
   hits a stop.
4. **Hysteresis model adequacy.** One stop element per point may make
   self-excitation too easy or too hard; tune against period data on
   residual magnetism (to be sourced); 2–3 weighted elements if loops look
   wrong to a physicist.
5. **Unresolved skin depths.** Solid iron at 40 Hz (≈ 0.8 mm) and fast
   copper are below a cell; semi-Lagrangian interpolation smears moving
   conductors. Test 13 must show verdicts survive refinement; if a contract's
   verdict does not, the contract changes (frequency, sizes), not the claim.
6. **Measure contracts vs discretisation bias.** The truth is what the
   *model* computes, not the analytic ideal; σ_max must stay ≥ 3× the bias
   the suite measures. TWO UNITS should give c to about 1 %, better than
   Weber and Kohlrausch's 3.1 × 10⁸, which is fine.
7. **Cross-browser determinism** of chaotic arc events (§3.8).
8. **Difficulty spread.** GAUSS, TWO UNITS and BALANCE are hard for an
   algebra-level player. Memos must carry them (in words) without naming
   anything; requisition keeps them from blocking.
9. **Period numbers to source**: zinc and coal prices and engine duty for
   the LATHE card; 1858 cable constants; carbon's coefficient; Earth-field
   ranges for candidate towns; contact arc constants.
10. **2-D sanity for a physicist.** Line dipoles (1/r²), equal end-on and
    broadside fields, and long-prism eddy currents will surprise; the manual
    says so up front, and GAUSS asks the player to measure the law rather
    than assume it.
11. **Leaks through the UI.** Any number shown is an instrument (§5.6). The
    robot-experimenter check in §8.2 catches leaks only for the routes it
    tries; playtesters should be asked to look for shortcuts.
