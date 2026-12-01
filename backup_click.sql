--
-- PostgreSQL database dump
--

\restrict rnh9Y0xA9bPyYIRakiMO4Z2cvJGPI6HAReKfgjONSluzXKWWQgu7bvcnvyzp9I9

-- Dumped from database version 18.6
-- Dumped by pg_dump version 18.6

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;

SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content; 
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: asignaciones_propuestas; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.asignaciones_propuestas (
    id integer NOT NULL,
    carga_academica_id integer NOT NULL,
    salon_original_id integer,
    dia_original character varying(15),
    hora_inicio_original time without time zone,
    hora_fin_original time without time zone,
    salon_propuesto_id integer,
    dia_propuesto character varying(15),
    hora_inicio_propuesta time without time zone,
    hora_fin_propuesta time without time zone,
    tuvo_conflicto boolean DEFAULT false NOT NULL,
    motivo_cambio text,
    tiene_solucion boolean DEFAULT true NOT NULL,
    razon_sin_solucion text,
    estado_aprobacion character varying(20) DEFAULT 'pendiente'::character varying NOT NULL,
    aprobado_por integer,
    aprobado_en timestamp without time zone,
    creado_en timestamp without time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.asignaciones_propuestas OWNER TO postgres;

--
-- Name: asignaciones_propuestas_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.asignaciones_propuestas_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.asignaciones_propuestas_id_seq OWNER TO postgres;

--
-- Name: asignaciones_propuestas_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.asignaciones_propuestas_id_seq OWNED BY public.asignaciones_propuestas.id;


--
-- Name: auditoria_asignaciones; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.auditoria_asignaciones (
    id integer NOT NULL,
    asignacion_id integer,
    materia character varying(150),
    docente character varying(150),
    salon_anterior character varying(100),
    salon_nuevo character varying(100),
    dia_anterior character varying(15),
    dia_nuevo character varying(15),
    hora_anterior character varying(20),
    hora_nueva character varying(20),
    motivo text,
    fecha_procesamiento timestamp without time zone DEFAULT now() NOT NULL,
    usuario_aprobo integer
);


ALTER TABLE public.auditoria_asignaciones OWNER TO postgres;

--
-- Name: auditoria_asignaciones_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.auditoria_asignaciones_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.auditoria_asignaciones_id_seq OWNER TO postgres;

--
-- Name: auditoria_asignaciones_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.auditoria_asignaciones_id_seq OWNED BY public.auditoria_asignaciones.id;


--
-- Name: bloques; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.bloques (
    id integer NOT NULL,
    nombre character varying(50) NOT NULL,
    created_at timestamp without time zone DEFAULT now()
);


ALTER TABLE public.bloques OWNER TO postgres;

--
-- Name: bloques_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.bloques_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.bloques_id_seq OWNER TO postgres;

--
-- Name: bloques_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.bloques_id_seq OWNED BY public.bloques.id;


--
-- Name: carga_academica; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.carga_academica (
    id integer NOT NULL,
    lote_id uuid NOT NULL,
    codigo_materia character varying(20),
    nombre_materia character varying(150) NOT NULL,
    docente_id integer,
    docente_nombre_original character varying(150),
    grupo character varying(50),
    estudiantes integer,
    dia character varying(15) NOT NULL,
    hora_inicio time without time zone NOT NULL,
    hora_fin time without time zone NOT NULL,
    salon_id integer,
    salon_nombre_original character varying(100),
    estado character varying(20) DEFAULT 'pendiente'::character varying NOT NULL,
    creado_en timestamp without time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.carga_academica OWNER TO postgres;

--
-- Name: carga_academica_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.carga_academica_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.carga_academica_id_seq OWNER TO postgres;

--
-- Name: carga_academica_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.carga_academica_id_seq OWNED BY public.carga_academica.id;


--
-- Name: docente_materias; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.docente_materias (
    id integer NOT NULL,
    usuario_id integer NOT NULL,
    materia_id integer NOT NULL
);


ALTER TABLE public.docente_materias OWNER TO postgres;

--
-- Name: docente_materias_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.docente_materias_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.docente_materias_id_seq OWNER TO postgres;

--
-- Name: docente_materias_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.docente_materias_id_seq OWNED BY public.docente_materias.id;


--
-- Name: historial; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.historial (
    id integer NOT NULL,
    solicitud_id integer NOT NULL,
    docente_id integer NOT NULL,
    salon_id integer NOT NULL,
    materia_id integer NOT NULL,
    hora_inicio timestamp without time zone NOT NULL,
    hora_fin timestamp without time zone NOT NULL,
    registrado_en timestamp without time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.historial OWNER TO postgres;

--
-- Name: historial_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.historial_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.historial_id_seq OWNER TO postgres;

--
-- Name: historial_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.historial_id_seq OWNED BY public.historial.id;


--
-- Name: horarios_fijos; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.horarios_fijos (
    id integer NOT NULL,
    materia_id integer,
    docente_id integer NOT NULL,
    salon_id integer NOT NULL,
    grupo character varying(50),
    dia character varying(15) NOT NULL,
    hora_inicio time without time zone NOT NULL,
    hora_fin time without time zone NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    origen_asignacion_id integer,
    creado_en timestamp without time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.horarios_fijos OWNER TO postgres;

--
-- Name: horarios_fijos_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.horarios_fijos_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.horarios_fijos_id_seq OWNER TO postgres;

--
-- Name: horarios_fijos_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.horarios_fijos_id_seq OWNED BY public.horarios_fijos.id;


--
-- Name: materias; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.materias (
    id integer NOT NULL,
    nombre character varying(150) NOT NULL,
    codigo character varying(20) NOT NULL
);


ALTER TABLE public.materias OWNER TO postgres;

--
-- Name: materias_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.materias_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.materias_id_seq OWNER TO postgres;

--
-- Name: materias_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.materias_id_seq OWNED BY public.materias.id;


--
-- Name: notificaciones; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.notificaciones (
    id integer NOT NULL,
    usuario_id integer NOT NULL,
    solicitud_id integer,
    tipo character varying(40) NOT NULL,
    mensaje text NOT NULL,
    leida boolean DEFAULT false NOT NULL,
    creado_en timestamp without time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.notificaciones OWNER TO postgres;

--
-- Name: notificaciones_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.notificaciones_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.notificaciones_id_seq OWNER TO postgres;

--
-- Name: notificaciones_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.notificaciones_id_seq OWNED BY public.notificaciones.id;


--
-- Name: roles; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.roles (
    id integer NOT NULL,
    nombre character varying(50) NOT NULL
);


ALTER TABLE public.roles OWNER TO postgres;

--
-- Name: roles_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.roles_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.roles_id_seq OWNER TO postgres;

--
-- Name: roles_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.roles_id_seq OWNED BY public.roles.id;


--
-- Name: salones; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.salones (
    id integer NOT NULL,
    nombre character varying(100) NOT NULL,
    bloque character varying(50) NOT NULL,
    capacidad integer DEFAULT 30 NOT NULL,
    disponible boolean DEFAULT true NOT NULL,
    piso integer DEFAULT 1,
    bloque_id integer
);


ALTER TABLE public.salones OWNER TO postgres;

--
-- Name: salones_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.salones_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.salones_id_seq OWNER TO postgres;

--
-- Name: salones_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.salones_id_seq OWNED BY public.salones.id;


--
-- Name: solicitudes; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.solicitudes (
    id integer NOT NULL,
    docente_id integer NOT NULL,
    salon_id integer NOT NULL,
    materia_id integer NOT NULL,
    estado character varying(20) DEFAULT 'pendiente'::character varying NOT NULL,
    hora_solicitud timestamp without time zone DEFAULT now() NOT NULL,
    hora_inicio timestamp without time zone,
    hora_fin timestamp without time zone,
    aprobado_por integer,
    CONSTRAINT estado_valido CHECK (((estado)::text = ANY (ARRAY[('pendiente'::character varying)::text, ('aprobada'::character varying)::text, ('rechazada'::character varying)::text, ('finalizada'::character varying)::text])))
);


ALTER TABLE public.solicitudes OWNER TO postgres;

--
-- Name: solicitudes_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.solicitudes_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.solicitudes_id_seq OWNER TO postgres;

--
-- Name: solicitudes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.solicitudes_id_seq OWNED BY public.solicitudes.id;


--
-- Name: usuarios; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.usuarios (
    id integer NOT NULL,
    rol_id integer NOT NULL,
    nombre character varying(100) NOT NULL,
    email character varying(150) NOT NULL,
    password_hash character varying(255) NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    creado_en timestamp without time zone DEFAULT now() NOT NULL,
    fcm_token character varying(255),
    apellidos character varying(150) NOT NULL
);


ALTER TABLE public.usuarios OWNER TO postgres;

--
-- Name: usuarios_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.usuarios_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.usuarios_id_seq OWNER TO postgres;

--
-- Name: usuarios_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.usuarios_id_seq OWNED BY public.usuarios.id;


--
-- Name: vista_docentes_materias; Type: VIEW; Schema: public; Owner: postgres
--

CREATE VIEW public.vista_docentes_materias AS
 SELECT u.id AS docente_id,
    u.nombre AS docente,
    u.email,
    u.activo,
    array_agg(m.nombre ORDER BY m.nombre) AS materias
   FROM (((public.usuarios u
     JOIN public.roles r ON (((r.id = u.rol_id) AND ((r.nombre)::text = 'docente'::text))))
     LEFT JOIN public.docente_materias dm ON ((dm.usuario_id = u.id)))
     LEFT JOIN public.materias m ON ((m.id = dm.materia_id)))
  GROUP BY u.id, u.nombre, u.email, u.activo;


ALTER VIEW public.vista_docentes_materias OWNER TO postgres;

--
-- Name: vista_historial; Type: VIEW; Schema: public; Owner: postgres
--

CREATE VIEW public.vista_historial AS
 SELECT h.id,
    u.nombre AS docente,
    s.nombre AS salon,
    s.bloque,
    m.nombre AS materia,
    h.hora_inicio,
    h.hora_fin,
    (EXTRACT(epoch FROM (h.hora_fin - h.hora_inicio)) / (60)::numeric) AS duracion_minutos,
    h.registrado_en
   FROM (((public.historial h
     JOIN public.usuarios u ON ((u.id = h.docente_id)))
     JOIN public.salones s ON ((s.id = h.salon_id)))
     JOIN public.materias m ON ((m.id = h.materia_id)))
  ORDER BY h.hora_inicio DESC;


ALTER VIEW public.vista_historial OWNER TO postgres;

--
-- Name: vista_resultado_carga; Type: VIEW; Schema: public; Owner: postgres
--

CREATE VIEW public.vista_resultado_carga AS
 SELECT ca.id AS carga_id,
    ca.lote_id,
    ca.codigo_materia,
    ca.nombre_materia,
    u.nombre AS docente,
    ca.grupo,
    ca.estudiantes,
    ca.dia AS dia_original,
    ca.hora_inicio AS hora_inicio_original,
    ca.hora_fin AS hora_fin_original,
    so.nombre AS salon_original,
    ap.dia_propuesto,
    ap.hora_inicio_propuesta,
    ap.hora_fin_propuesta,
    sp.nombre AS salon_propuesto,
    ap.tuvo_conflicto,
    ap.motivo_cambio,
    ap.tiene_solucion,
    ap.razon_sin_solucion,
    ap.estado_aprobacion,
    ca.estado
   FROM ((((public.carga_academica ca
     LEFT JOIN public.usuarios u ON ((u.id = ca.docente_id)))
     LEFT JOIN public.salones so ON ((so.id = ca.salon_id)))
     LEFT JOIN public.asignaciones_propuestas ap ON ((ap.carga_academica_id = ca.id)))
     LEFT JOIN public.salones sp ON ((sp.id = ap.salon_propuesto_id)))
  ORDER BY ca.lote_id, ca.dia, ca.hora_inicio;


ALTER VIEW public.vista_resultado_carga OWNER TO postgres;

--
-- Name: asignaciones_propuestas id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.asignaciones_propuestas ALTER COLUMN id SET DEFAULT nextval('public.asignaciones_propuestas_id_seq'::regclass);


--
-- Name: auditoria_asignaciones id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.auditoria_asignaciones ALTER COLUMN id SET DEFAULT nextval('public.auditoria_asignaciones_id_seq'::regclass);


--
-- Name: bloques id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.bloques ALTER COLUMN id SET DEFAULT nextval('public.bloques_id_seq'::regclass);


--
-- Name: carga_academica id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.carga_academica ALTER COLUMN id SET DEFAULT nextval('public.carga_academica_id_seq'::regclass);


--
-- Name: docente_materias id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.docente_materias ALTER COLUMN id SET DEFAULT nextval('public.docente_materias_id_seq'::regclass);


--
-- Name: historial id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.historial ALTER COLUMN id SET DEFAULT nextval('public.historial_id_seq'::regclass);


--
-- Name: horarios_fijos id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.horarios_fijos ALTER COLUMN id SET DEFAULT nextval('public.horarios_fijos_id_seq'::regclass);


--
-- Name: materias id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.materias ALTER COLUMN id SET DEFAULT nextval('public.materias_id_seq'::regclass);


--
-- Name: notificaciones id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notificaciones ALTER COLUMN id SET DEFAULT nextval('public.notificaciones_id_seq'::regclass);


--
-- Name: roles id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.roles ALTER COLUMN id SET DEFAULT nextval('public.roles_id_seq'::regclass);


--
-- Name: salones id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.salones ALTER COLUMN id SET DEFAULT nextval('public.salones_id_seq'::regclass);


--
-- Name: solicitudes id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.solicitudes ALTER COLUMN id SET DEFAULT nextval('public.solicitudes_id_seq'::regclass);


--
-- Name: usuarios id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.usuarios ALTER COLUMN id SET DEFAULT nextval('public.usuarios_id_seq'::regclass);


--
-- Data for Name: asignaciones_propuestas; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.asignaciones_propuestas (id, carga_academica_id, salon_original_id, dia_original, hora_inicio_original, hora_fin_original, salon_propuesto_id, dia_propuesto, hora_inicio_propuesta, hora_fin_propuesta, tuvo_conflicto, motivo_cambio, tiene_solucion, razon_sin_solucion, estado_aprobacion, aprobado_por, aprobado_en, creado_en) FROM stdin;
1	4	\N	lunes	08:00:00	10:00:00	\N	lunes	08:00:00	10:00:00	f	\N	t	\N	pendiente	\N	\N	2026-09-06 09:05:27.573115
2	5	\N	lunes	08:00:00	10:00:00	\N	lunes	08:00:00	10:00:00	f	\N	t	\N	pendiente	\N	\N	2026-09-06 09:05:27.588718
3	6	\N	lunes	08:00:00	10:00:00	\N	lunes	08:00:00	10:00:00	f	\N	t	\N	pendiente	\N	\N	2026-09-06 09:05:27.59075
4	4	\N	lunes	08:00:00	10:00:00	\N	lunes	08:00:00	10:00:00	f	\N	t	\N	pendiente	\N	\N	2026-09-06 09:08:31.027676
5	5	\N	lunes	08:00:00	10:00:00	\N	lunes	08:00:00	10:00:00	f	\N	t	\N	pendiente	\N	\N	2026-09-06 09:08:31.036904
6	6	\N	lunes	08:00:00	10:00:00	\N	lunes	08:00:00	10:00:00	f	\N	t	\N	pendiente	\N	\N	2026-09-06 09:08:31.039769
7	7	\N	lunes	08:00:00	10:00:00	\N	lunes	08:00:00	10:00:00	f	\N	t	\N	pendiente	\N	\N	2026-09-06 10:00:18.411344
8	8	\N	lunes	08:00:00	10:00:00	\N	lunes	08:00:00	10:00:00	f	\N	t	\N	pendiente	\N	\N	2026-09-06 10:00:18.423616
9	9	\N	lunes	08:00:00	10:00:00	\N	lunes	08:00:00	10:00:00	f	\N	t	\N	pendiente	\N	\N	2026-09-06 10:00:18.427055
10	10	\N	lunes	08:00:00	10:00:00	\N	lunes	08:00:00	10:00:00	f	\N	t	\N	pendiente	\N	\N	2026-09-06 10:06:38.645409
11	11	\N	lunes	08:00:00	10:00:00	\N	lunes	08:00:00	10:00:00	f	\N	t	\N	pendiente	\N	\N	2026-09-06 10:06:38.662069
12	12	\N	lunes	08:00:00	10:00:00	\N	lunes	08:00:00	10:00:00	f	\N	t	\N	pendiente	\N	\N	2026-09-06 10:06:38.665062
13	13	\N	lunes	08:00:00	10:00:00	\N	lunes	08:00:00	10:00:00	f	\N	t	\N	pendiente	\N	\N	2026-09-06 10:08:28.118472
14	14	\N	lunes	08:00:00	10:00:00	\N	lunes	08:00:00	10:00:00	f	\N	t	\N	pendiente	\N	\N	2026-09-06 10:08:28.123544
15	15	\N	lunes	08:00:00	10:00:00	\N	lunes	08:00:00	10:00:00	f	\N	t	\N	pendiente	\N	\N	2026-09-06 10:08:28.127277
16	19	\N	lunes	08:00:00	10:00:00	\N	lunes	08:00:00	10:00:00	f	\N	t	\N	pendiente	\N	\N	2026-09-06 10:10:35.395539
17	20	\N	lunes	08:00:00	10:00:00	\N	lunes	08:00:00	10:00:00	f	\N	t	\N	pendiente	\N	\N	2026-09-06 10:10:35.411067
18	21	\N	lunes	08:00:00	10:00:00	\N	lunes	08:00:00	10:00:00	f	\N	t	\N	pendiente	\N	\N	2026-09-06 10:10:35.414519
19	22	7	lunes	08:00:00	10:00:00	7	lunes	08:00:00	10:00:00	f	\N	t	\N	pendiente	\N	\N	2026-09-06 10:16:59.102358
20	23	7	lunes	08:00:00	10:00:00	7	lunes	08:00:00	10:00:00	f	\N	t	\N	pendiente	\N	\N	2026-09-06 10:16:59.109942
21	24	7	lunes	08:00:00	10:00:00	7	lunes	08:00:00	10:00:00	f	\N	t	\N	pendiente	\N	\N	2026-09-06 10:16:59.113477
22	28	7	lunes	08:00:00	10:00:00	7	lunes	08:00:00	10:00:00	t	Conflicto de sal├│n/horario con otra clase. Reasignada a sal├│n 7 el lunes 08:00-10:00.	t	\N	pendiente	\N	\N	2026-09-06 10:32:02.144581
23	29	7	lunes	08:00:00	10:00:00	7	sabado	19:00:00	21:00:00	t	Conflicto de sal├│n/horario con otra clase. Reasignada a sal├│n 7 el sabado 19:00-21:00.	t	\N	pendiente	\N	\N	2026-09-06 10:32:02.155247
24	30	7	lunes	08:00:00	10:00:00	7	lunes	08:00:00	10:00:00	t	Conservada: ten├¡a prioridad sobre otra clase en el mismo sal├│n/horario.	t	\N	pendiente	\N	\N	2026-09-06 10:32:02.158159
25	31	7	lunes	08:00:00	10:00:00	7	lunes	08:00:00	10:00:00	t	Conflicto de sal├│n/horario con otra clase. Reasignada a sal├│n 7 el lunes 08:00-10:00.	t	\N	pendiente	\N	\N	2026-09-06 10:34:01.767507
26	32	7	lunes	08:00:00	10:00:00	7	sabado	19:00:00	21:00:00	t	Conflicto de sal├│n/horario con otra clase. Reasignada a sal├│n 7 el sabado 19:00-21:00.	t	\N	pendiente	\N	\N	2026-09-06 10:34:01.784062
27	33	7	lunes	08:00:00	10:00:00	7	lunes	08:00:00	10:00:00	t	Conservada: ten├¡a prioridad sobre otra clase en el mismo sal├│n/horario.	t	\N	pendiente	\N	\N	2026-09-06 10:34:01.786891
28	34	7	lunes	08:00:00	10:00:00	7	lunes	08:00:00	10:00:00	t	Conflicto de sal├│n/horario con otra clase. Reasignada a sal├│n 7 el lunes 08:00-10:00.	t	\N	aprobado	1	2026-09-07 19:19:13.514578	2026-09-07 19:19:10.495336
29	35	7	lunes	08:00:00	10:00:00	7	sabado	19:00:00	21:00:00	t	Conflicto de sal├│n/horario con otra clase. Reasignada a sal├│n 7 el sabado 19:00-21:00.	t	\N	aprobado	1	2026-09-07 19:19:13.514578	2026-09-07 19:19:10.497573
30	36	7	lunes	08:00:00	10:00:00	7	lunes	08:00:00	10:00:00	t	Conservada: ten├¡a prioridad sobre otra clase en el mismo sal├│n/horario.	t	\N	aprobado	1	2026-09-07 19:19:13.514578	2026-09-07 19:19:10.498624
31	37	7	lunes	08:00:00	10:00:00	7	lunes	08:00:00	10:00:00	t	Conflicto de sal├│n/horario con otra clase. Reasignada a sal├│n 7 el lunes 08:00-10:00.	t	\N	aprobado	1	2026-09-07 19:21:32.477002	2026-09-07 19:21:30.921948
32	38	7	lunes	08:00:00	10:00:00	7	sabado	19:00:00	21:00:00	t	Conflicto de sal├│n/horario con otra clase. Reasignada a sal├│n 7 el sabado 19:00-21:00.	t	\N	aprobado	1	2026-09-07 19:21:32.477002	2026-09-07 19:21:30.92376
33	39	7	lunes	08:00:00	10:00:00	7	lunes	08:00:00	10:00:00	t	Conservada: ten├¡a prioridad sobre otra clase en el mismo sal├│n/horario.	t	\N	aprobado	1	2026-09-07 19:21:32.477002	2026-09-07 19:21:30.924557
34	40	7	lunes	08:00:00	10:00:00	7	lunes	08:00:00	10:00:00	t	Conflicto de sal├│n/horario con otra clase. Reasignada a sal├│n 7 el lunes 08:00-10:00.	t	\N	aprobado	1	2026-09-07 19:26:16.304204	2026-09-07 19:26:06.896262
35	41	7	lunes	08:00:00	10:00:00	7	sabado	19:00:00	21:00:00	t	Conflicto de sal├│n/horario con otra clase. Reasignada a sal├│n 7 el sabado 19:00-21:00.	t	\N	aprobado	1	2026-09-07 19:26:16.304204	2026-09-07 19:26:06.899444
36	42	7	lunes	08:00:00	10:00:00	7	lunes	08:00:00	10:00:00	t	Conservada: ten├¡a prioridad sobre otra clase en el mismo sal├│n/horario.	t	\N	aprobado	1	2026-09-07 19:26:16.304204	2026-09-07 19:26:06.900885
37	43	7	lunes	08:00:00	10:00:00	7	lunes	08:00:00	10:00:00	t	Conflicto de sal├│n/horario con otra clase. Reasignada a sal├│n 7 el lunes 08:00-10:00.	t	\N	aprobado	1	2026-09-07 20:20:52.616513	2026-09-07 20:20:47.194332
38	44	7	lunes	08:00:00	10:00:00	7	sabado	19:00:00	21:00:00	t	Conflicto de sal├│n/horario con otra clase. Reasignada a sal├│n 7 el sabado 19:00-21:00.	t	\N	aprobado	1	2026-09-07 20:20:52.616513	2026-09-07 20:20:47.197082
39	45	7	lunes	08:00:00	10:00:00	7	lunes	08:00:00	10:00:00	t	Conservada: ten├¡a prioridad sobre otra clase en el mismo sal├│n/horario.	t	\N	aprobado	1	2026-09-07 20:20:52.616513	2026-09-07 20:20:47.198653
\.


--
-- Data for Name: auditoria_asignaciones; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.auditoria_asignaciones (id, asignacion_id, materia, docente, salon_anterior, salon_nuevo, dia_anterior, dia_nuevo, hora_anterior, hora_nueva, motivo, fecha_procesamiento, usuario_aprobo) FROM stdin;
1	28	Programaci├│n	\N	SALON 101	SALON 101	lunes	lunes	08:00:00	08:00:00	Conflicto de sal├│n/horario con otra clase. Reasignada a sal├│n 7 el lunes 08:00-10:00.	2026-09-07 19:19:13.514578	1
2	29	Base de Datos	\N	SALON 101	SALON 101	lunes	sabado	08:00:00	19:00:00	Conflicto de sal├│n/horario con otra clase. Reasignada a sal├│n 7 el sabado 19:00-21:00.	2026-09-07 19:19:13.514578	1
3	30	Redes	\N	SALON 101	SALON 101	lunes	lunes	08:00:00	08:00:00	Conservada: ten├¡a prioridad sobre otra clase en el mismo sal├│n/horario.	2026-09-07 19:19:13.514578	1
4	31	Programaci├│n	\N	SALON 101	SALON 101	lunes	lunes	08:00:00	08:00:00	Conflicto de sal├│n/horario con otra clase. Reasignada a sal├│n 7 el lunes 08:00-10:00.	2026-09-07 19:21:32.477002	1
5	32	Base de Datos	\N	SALON 101	SALON 101	lunes	sabado	08:00:00	19:00:00	Conflicto de sal├│n/horario con otra clase. Reasignada a sal├│n 7 el sabado 19:00-21:00.	2026-09-07 19:21:32.477002	1
6	33	Redes	\N	SALON 101	SALON 101	lunes	lunes	08:00:00	08:00:00	Conservada: ten├¡a prioridad sobre otra clase en el mismo sal├│n/horario.	2026-09-07 19:21:32.477002	1
7	34	Programaci├│n	\N	SALON 101	SALON 101	lunes	lunes	08:00:00	08:00:00	Conflicto de sal├│n/horario con otra clase. Reasignada a sal├│n 7 el lunes 08:00-10:00.	2026-09-07 19:26:16.304204	1
8	35	Base de Datos	\N	SALON 101	SALON 101	lunes	sabado	08:00:00	19:00:00	Conflicto de sal├│n/horario con otra clase. Reasignada a sal├│n 7 el sabado 19:00-21:00.	2026-09-07 19:26:16.304204	1
9	36	Redes	\N	SALON 101	SALON 101	lunes	lunes	08:00:00	08:00:00	Conservada: ten├¡a prioridad sobre otra clase en el mismo sal├│n/horario.	2026-09-07 19:26:16.304204	1
10	37	Programaci├│n	\N	SALON 101	SALON 101	lunes	lunes	08:00:00	08:00:00	Conflicto de sal├│n/horario con otra clase. Reasignada a sal├│n 7 el lunes 08:00-10:00.	2026-09-07 20:20:52.616513	1
11	38	Base de Datos	\N	SALON 101	SALON 101	lunes	sabado	08:00:00	19:00:00	Conflicto de sal├│n/horario con otra clase. Reasignada a sal├│n 7 el sabado 19:00-21:00.	2026-09-07 20:20:52.616513	1
12	39	Redes	\N	SALON 101	SALON 101	lunes	lunes	08:00:00	08:00:00	Conservada: ten├¡a prioridad sobre otra clase en el mismo sal├│n/horario.	2026-09-07 20:20:52.616513	1
\.


--
-- Data for Name: bloques; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.bloques (id, nombre, created_at) FROM stdin;
1	bloque h	2026-05-19 22:27:18.243386
2	bloque I	2026-05-19 22:27:46.802825
3	BLOQUE I	2026-05-29 20:12:58.800519
\.


--
-- Data for Name: carga_academica; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.carga_academica (id, lote_id, codigo_materia, nombre_materia, docente_id, docente_nombre_original, grupo, estudiantes, dia, hora_inicio, hora_fin, salon_id, salon_nombre_original, estado, creado_en) FROM stdin;
1	61a87c25-9caa-4dab-8ce7-5c2b5e3e8615	PRG101	Programaci├│n	\N		A	25	lunes	08:00:00	10:00:00	\N	Sal├│n 101	pendiente	2026-09-06 09:00:01.654475
2	61a87c25-9caa-4dab-8ce7-5c2b5e3e8615	BD201	Base de Datos	\N		B	30	lunes	08:00:00	10:00:00	\N	Sal├│n 102	pendiente	2026-09-06 09:00:01.67938
3	61a87c25-9caa-4dab-8ce7-5c2b5e3e8615	RED301	Redes	\N		C	20	lunes	08:00:00	10:00:00	\N	Sal├│n 102	pendiente	2026-09-06 09:00:01.681597
30	9daba7b0-e636-4450-a273-3cf59886f93d	RED301	Redes	\N		C	8	lunes	08:00:00	10:00:00	7	SALON 101	sin_conflicto	2026-09-06 10:32:00.144462
4	372ba909-2b04-4a77-983d-c12b82d1fb40	PRG101	Programaci├│n	\N		A	25	lunes	08:00:00	10:00:00	\N	Sal├│n 101	sin_conflicto	2026-09-06 09:05:25.533088
5	372ba909-2b04-4a77-983d-c12b82d1fb40	BD201	Base de Datos	\N		B	30	lunes	08:00:00	10:00:00	\N	Sal├│n 102	sin_conflicto	2026-09-06 09:05:25.54936
6	372ba909-2b04-4a77-983d-c12b82d1fb40	RED301	Redes	\N		C	20	lunes	08:00:00	10:00:00	\N	Sal├│n 102	sin_conflicto	2026-09-06 09:05:25.551486
7	5d21c968-d660-4286-b62a-bc712f4af865	PRG101	Programaci├│n	\N		A	25	lunes	08:00:00	10:00:00	\N	Sal├│n 101	sin_conflicto	2026-09-06 10:00:08.296476
8	5d21c968-d660-4286-b62a-bc712f4af865	BD201	Base de Datos	\N		B	30	lunes	08:00:00	10:00:00	\N	Sal├│n 102	sin_conflicto	2026-09-06 10:00:08.310123
9	5d21c968-d660-4286-b62a-bc712f4af865	RED301	Redes	\N		C	20	lunes	08:00:00	10:00:00	\N	Sal├│n 102	sin_conflicto	2026-09-06 10:00:08.311372
10	10626ffd-02eb-4e35-ad44-6ad76c8edcc7	PRG101	Programaci├│n	\N		A	25	lunes	08:00:00	10:00:00	\N	Sal├│n 101	sin_conflicto	2026-09-06 10:06:34.471175
11	10626ffd-02eb-4e35-ad44-6ad76c8edcc7	BD201	Base de Datos	\N		B	30	lunes	08:00:00	10:00:00	\N	Sal├│n 102	sin_conflicto	2026-09-06 10:06:34.483531
12	10626ffd-02eb-4e35-ad44-6ad76c8edcc7	RED301	Redes	\N		C	20	lunes	08:00:00	10:00:00	\N	Sal├│n 102	sin_conflicto	2026-09-06 10:06:34.48576
13	15dc8a49-6d00-41cd-b23a-776c77699c2b	PRG101	Programaci├│n	\N		A	25	lunes	08:00:00	10:00:00	\N	Sal├│n 101	sin_conflicto	2026-09-06 10:08:26.812398
14	15dc8a49-6d00-41cd-b23a-776c77699c2b	BD201	Base de Datos	\N		B	30	lunes	08:00:00	10:00:00	\N	Sal├│n 102	sin_conflicto	2026-09-06 10:08:26.81834
15	15dc8a49-6d00-41cd-b23a-776c77699c2b	RED301	Redes	\N		C	20	lunes	08:00:00	10:00:00	\N	Sal├│n 102	sin_conflicto	2026-09-06 10:08:26.820716
16	c25f79f1-0284-4f13-abb9-c24512e6081c	PRG101	Programaci├│n	\N		A	25	lunes	08:00:00	10:00:00	\N	Sal├│n 101	pendiente	2026-09-06 10:10:28.56361
17	c25f79f1-0284-4f13-abb9-c24512e6081c	BD201	Base de Datos	\N		B	30	lunes	08:00:00	10:00:00	\N	Sal├│n 102	pendiente	2026-09-06 10:10:28.57256
18	c25f79f1-0284-4f13-abb9-c24512e6081c	RED301	Redes	\N		C	20	lunes	08:00:00	10:00:00	\N	Sal├│n 102	pendiente	2026-09-06 10:10:28.574753
19	815c3552-2c60-4fe2-a337-211ed8dd53ab	PRG101	Programaci├│n	\N		A	25	lunes	08:00:00	10:00:00	\N	Sal├│n 101	sin_conflicto	2026-09-06 10:10:30.115472
20	815c3552-2c60-4fe2-a337-211ed8dd53ab	BD201	Base de Datos	\N		B	30	lunes	08:00:00	10:00:00	\N	Sal├│n 102	sin_conflicto	2026-09-06 10:10:30.119082
21	815c3552-2c60-4fe2-a337-211ed8dd53ab	RED301	Redes	\N		C	20	lunes	08:00:00	10:00:00	\N	Sal├│n 102	sin_conflicto	2026-09-06 10:10:30.122028
22	f7240abf-f156-49ae-a69e-cfa7cbe1f94c	PRG101	Programaci├│n	\N		A	10	lunes	08:00:00	10:00:00	7	SALON 101	sin_conflicto	2026-09-06 10:16:57.65744
23	f7240abf-f156-49ae-a69e-cfa7cbe1f94c	BD201	Base de Datos	\N		B	12	lunes	08:00:00	10:00:00	7	SALON 101	sin_conflicto	2026-09-06 10:16:57.680802
24	f7240abf-f156-49ae-a69e-cfa7cbe1f94c	RED301	Redes	\N		C	8	lunes	08:00:00	10:00:00	7	SALON 101	sin_conflicto	2026-09-06 10:16:57.682454
25	57397bc8-084c-408d-a1bb-ad4ced76a691	PRG101	Programaci├│n	\N		A	10	lunes	08:00:00	10:00:00	7	SALON 101	pendiente	2026-09-06 10:29:49.909234
26	57397bc8-084c-408d-a1bb-ad4ced76a691	BD201	Base de Datos	\N		B	12	lunes	08:00:00	10:00:00	7	SALON 101	pendiente	2026-09-06 10:29:49.92647
27	57397bc8-084c-408d-a1bb-ad4ced76a691	RED301	Redes	\N		C	8	lunes	08:00:00	10:00:00	7	SALON 101	pendiente	2026-09-06 10:29:49.929271
28	9daba7b0-e636-4450-a273-3cf59886f93d	PRG101	Programaci├│n	\N		A	10	lunes	08:00:00	10:00:00	7	SALON 101	reasignado	2026-09-06 10:32:00.123481
29	9daba7b0-e636-4450-a273-3cf59886f93d	BD201	Base de Datos	\N		B	12	lunes	08:00:00	10:00:00	7	SALON 101	reasignado	2026-09-06 10:32:00.142035
31	d06aa0f1-2fbf-4ccf-aaa0-667d50d1b99c	PRG101	Programaci├│n	\N		A	10	lunes	08:00:00	10:00:00	7	SALON 101	reasignado	2026-09-06 10:33:58.208853
32	d06aa0f1-2fbf-4ccf-aaa0-667d50d1b99c	BD201	Base de Datos	\N		B	12	lunes	08:00:00	10:00:00	7	SALON 101	reasignado	2026-09-06 10:33:58.224757
33	d06aa0f1-2fbf-4ccf-aaa0-667d50d1b99c	RED301	Redes	\N		C	8	lunes	08:00:00	10:00:00	7	SALON 101	sin_conflicto	2026-09-06 10:33:58.226868
34	d8253aaa-29be-49d9-9f92-7cecd2fb9cf1	PRG101	Programaci├│n	4	cjosevega@unicesar.edu.co	A	10	lunes	08:00:00	10:00:00	7	SALON 101	aprobado	2026-09-07 19:19:05.694325
35	d8253aaa-29be-49d9-9f92-7cecd2fb9cf1	BD201	Base de Datos	\N		B	12	lunes	08:00:00	10:00:00	7	SALON 101	aprobado	2026-09-07 19:19:05.698884
36	d8253aaa-29be-49d9-9f92-7cecd2fb9cf1	RED301	Redes	\N		C	8	lunes	08:00:00	10:00:00	7	SALON 101	aprobado	2026-09-07 19:19:05.69976
37	ecb8daa0-1702-49e5-a772-432ecf9ba43a	PRG101	Programaci├│n	4	cjosevega@unicesar.edu.co	A	10	lunes	08:00:00	10:00:00	7	SALON 101	aprobado	2026-09-07 19:21:28.326203
38	ecb8daa0-1702-49e5-a772-432ecf9ba43a	BD201	Base de Datos	\N		B	12	lunes	08:00:00	10:00:00	7	SALON 101	aprobado	2026-09-07 19:21:28.328397
39	ecb8daa0-1702-49e5-a772-432ecf9ba43a	RED301	Redes	\N		C	8	lunes	08:00:00	10:00:00	7	SALON 101	aprobado	2026-09-07 19:21:28.329112
40	98284bf7-5767-47fb-9d0f-1d01eb4d7862	PRG101	Programaci├│n	4	cjosevega@unicesar.edu.co	A	10	lunes	08:00:00	10:00:00	7	SALON 101	aprobado	2026-09-07 19:23:55.443405
41	98284bf7-5767-47fb-9d0f-1d01eb4d7862	BD201	Base de Datos	\N		B	12	lunes	08:00:00	10:00:00	7	SALON 101	aprobado	2026-09-07 19:23:55.445524
42	98284bf7-5767-47fb-9d0f-1d01eb4d7862	RED301	Redes	\N		C	8	lunes	08:00:00	10:00:00	7	SALON 101	aprobado	2026-09-07 19:23:55.446044
43	9baebffa-452e-4831-a34c-0f62208f653b	PRG101	Programaci├│n	4	cjosevega@unicesar.edu.co	A	10	lunes	08:00:00	10:00:00	7	SALON 101	aprobado	2026-09-07 20:20:43.515662
44	9baebffa-452e-4831-a34c-0f62208f653b	BD201	Base de Datos	\N		B	12	lunes	08:00:00	10:00:00	7	SALON 101	aprobado	2026-09-07 20:20:43.519216
45	9baebffa-452e-4831-a34c-0f62208f653b	RED301	Redes	\N		C	8	lunes	08:00:00	10:00:00	7	SALON 101	aprobado	2026-09-07 20:20:43.519841
\.


--
-- Data for Name: docente_materias; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.docente_materias (id, usuario_id, materia_id) FROM stdin;
\.


--
-- Data for Name: historial; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.historial (id, solicitud_id, docente_id, salon_id, materia_id, hora_inicio, hora_fin, registrado_en) FROM stdin;
\.


--
-- Data for Name: horarios_fijos; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.horarios_fijos (id, materia_id, docente_id, salon_id, grupo, dia, hora_inicio, hora_fin, activo, origen_asignacion_id, creado_en) FROM stdin;
\.


--
-- Data for Name: materias; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.materias (id, nombre, codigo) FROM stdin;
5	MATEMATICAS	MAT1
\.


--
-- Data for Name: notificaciones; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.notificaciones (id, usuario_id, solicitud_id, tipo, mensaje, leida, creado_en) FROM stdin;
\.


--
-- Data for Name: roles; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.roles (id, nombre) FROM stdin;
1	administrador
2	monitor
3	docente
\.


--
-- Data for Name: salones; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.salones (id, nombre, bloque, capacidad, disponible, piso, bloque_id) FROM stdin;
7	SALON 101	BLOQUE I	30	t	1	\N
\.


--
-- Data for Name: solicitudes; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.solicitudes (id, docente_id, salon_id, materia_id, estado, hora_solicitud, hora_inicio, hora_fin, aprobado_por) FROM stdin;
\.


--
-- Data for Name: usuarios; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.usuarios (id, rol_id, nombre, email, password_hash, activo, creado_en, fcm_token, apellidos) FROM stdin;
1	1	diego	dandrespolo@unicesar.edu.co	$2a$10$9/pUrNy67cALQL.QkMahHeuGzdPS9HuYKJmnrpbQvXl2bbWMLxZuO	t	2026-05-19 23:10:49.780984	\N	polo
4	3	Cristian Jose	cjosevega@unicesar.edu.co	$2a$10$BZtITul0IIaSnhsKFmgdsuGfXW5rRpv2vrscU4NRcsGdUSFmIBAPu	t	2026-09-07 19:03:41.02721	\N	Vega Chiquillo
6	2	Monitos	monitro@unicesar.edu.co	$2a$10$LnxxAIKoXPucowgXFFIzjewVNUB5dev3pItV48jT1tQYtAFUipe5e	t	2026-09-07 19:05:59.398207	\N	Monitor
\.


--
-- Name: asignaciones_propuestas_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.asignaciones_propuestas_id_seq', 39, true);


--
-- Name: auditoria_asignaciones_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.auditoria_asignaciones_id_seq', 12, true);


--
-- Name: bloques_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.bloques_id_seq', 3, true);


--
-- Name: carga_academica_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.carga_academica_id_seq', 45, true);


--
-- Name: docente_materias_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.docente_materias_id_seq', 1, true);


--
-- Name: historial_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.historial_id_seq', 1, false);


--
-- Name: horarios_fijos_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.horarios_fijos_id_seq', 1, false);


--
-- Name: materias_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.materias_id_seq', 5, true);


--
-- Name: notificaciones_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.notificaciones_id_seq', 1, true);


--
-- Name: roles_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.roles_id_seq', 3, true);


--
-- Name: salones_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.salones_id_seq', 7, true);


--
-- Name: solicitudes_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.solicitudes_id_seq', 1, true);


--
-- Name: usuarios_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.usuarios_id_seq', 6, true);


--
-- Name: asignaciones_propuestas asignaciones_propuestas_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.asignaciones_propuestas
    ADD CONSTRAINT asignaciones_propuestas_pkey PRIMARY KEY (id);


--
-- Name: auditoria_asignaciones auditoria_asignaciones_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.auditoria_asignaciones
    ADD CONSTRAINT auditoria_asignaciones_pkey PRIMARY KEY (id);


--
-- Name: bloques bloques_nombre_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.bloques
    ADD CONSTRAINT bloques_nombre_key UNIQUE (nombre);


--
-- Name: bloques bloques_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.bloques
    ADD CONSTRAINT bloques_pkey PRIMARY KEY (id);


--
-- Name: carga_academica carga_academica_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.carga_academica
    ADD CONSTRAINT carga_academica_pkey PRIMARY KEY (id);


--
-- Name: docente_materias docente_materias_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.docente_materias
    ADD CONSTRAINT docente_materias_pkey PRIMARY KEY (id);


--
-- Name: docente_materias docente_materias_usuario_id_materia_id_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.docente_materias
    ADD CONSTRAINT docente_materias_usuario_id_materia_id_key UNIQUE (usuario_id, materia_id);


--
-- Name: historial historial_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.historial
    ADD CONSTRAINT historial_pkey PRIMARY KEY (id);


--
-- Name: horarios_fijos horarios_fijos_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.horarios_fijos
    ADD CONSTRAINT horarios_fijos_pkey PRIMARY KEY (id);


--
-- Name: materias materias_codigo_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.materias
    ADD CONSTRAINT materias_codigo_key UNIQUE (codigo);


--
-- Name: materias materias_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.materias
    ADD CONSTRAINT materias_pkey PRIMARY KEY (id);


--
-- Name: horarios_fijos no_duplicar; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.horarios_fijos
    ADD CONSTRAINT no_duplicar UNIQUE (salon_id, dia, hora_inicio, hora_fin);


--
-- Name: notificaciones notificaciones_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notificaciones
    ADD CONSTRAINT notificaciones_pkey PRIMARY KEY (id);


--
-- Name: roles roles_nombre_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_nombre_key UNIQUE (nombre);


--
-- Name: roles roles_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (id);


--
-- Name: salones salones_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.salones
    ADD CONSTRAINT salones_pkey PRIMARY KEY (id);


--
-- Name: solicitudes solicitudes_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.solicitudes
    ADD CONSTRAINT solicitudes_pkey PRIMARY KEY (id);


--
-- Name: usuarios usuarios_email_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.usuarios
    ADD CONSTRAINT usuarios_email_key UNIQUE (email);


--
-- Name: usuarios usuarios_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.usuarios
    ADD CONSTRAINT usuarios_pkey PRIMARY KEY (id);


--
-- Name: idx_asignaciones_carga; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_asignaciones_carga ON public.asignaciones_propuestas USING btree (carga_academica_id);


--
-- Name: idx_asignaciones_estado; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_asignaciones_estado ON public.asignaciones_propuestas USING btree (estado_aprobacion);


--
-- Name: idx_carga_docente; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_carga_docente ON public.carga_academica USING btree (docente_id);


--
-- Name: idx_carga_lote; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_carga_lote ON public.carga_academica USING btree (lote_id);


--
-- Name: idx_historial_docente; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_historial_docente ON public.historial USING btree (docente_id);


--
-- Name: idx_historial_fecha; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_historial_fecha ON public.historial USING btree (hora_inicio);


--
-- Name: idx_historial_salon; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_historial_salon ON public.historial USING btree (salon_id);


--
-- Name: idx_horarios_dia; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_horarios_dia ON public.horarios_fijos USING btree (dia);


--
-- Name: idx_horarios_docente; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_horarios_docente ON public.horarios_fijos USING btree (docente_id);


--
-- Name: idx_horarios_salon; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_horarios_salon ON public.horarios_fijos USING btree (salon_id);


--
-- Name: idx_notificaciones_usuario; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_notificaciones_usuario ON public.notificaciones USING btree (usuario_id);


--
-- Name: idx_solicitudes_docente; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_solicitudes_docente ON public.solicitudes USING btree (docente_id);


--
-- Name: idx_solicitudes_estado; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_solicitudes_estado ON public.solicitudes USING btree (estado);


--
-- Name: idx_solicitudes_hora; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_solicitudes_hora ON public.solicitudes USING btree (hora_solicitud);


--
-- Name: idx_solicitudes_salon; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_solicitudes_salon ON public.solicitudes USING btree (salon_id);


--
-- Name: idx_usuarios_email; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_usuarios_email ON public.usuarios USING btree (email);


--
-- Name: no_duplicar_horario; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX no_duplicar_horario ON public.horarios_fijos USING btree (salon_id, dia, hora_inicio, hora_fin) WHERE (activo = true);


--
-- Name: asignaciones_propuestas asignaciones_propuestas_aprobado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.asignaciones_propuestas
    ADD CONSTRAINT asignaciones_propuestas_aprobado_por_fkey FOREIGN KEY (aprobado_por) REFERENCES public.usuarios(id);


--
-- Name: asignaciones_propuestas asignaciones_propuestas_carga_academica_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.asignaciones_propuestas
    ADD CONSTRAINT asignaciones_propuestas_carga_academica_id_fkey FOREIGN KEY (carga_academica_id) REFERENCES public.carga_academica(id);


--
-- Name: asignaciones_propuestas asignaciones_propuestas_salon_original_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.asignaciones_propuestas
    ADD CONSTRAINT asignaciones_propuestas_salon_original_id_fkey FOREIGN KEY (salon_original_id) REFERENCES public.salones(id);


--
-- Name: asignaciones_propuestas asignaciones_propuestas_salon_propuesto_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.asignaciones_propuestas
    ADD CONSTRAINT asignaciones_propuestas_salon_propuesto_id_fkey FOREIGN KEY (salon_propuesto_id) REFERENCES public.salones(id);


--
-- Name: auditoria_asignaciones auditoria_asignaciones_asignacion_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.auditoria_asignaciones
    ADD CONSTRAINT auditoria_asignaciones_asignacion_id_fkey FOREIGN KEY (asignacion_id) REFERENCES public.asignaciones_propuestas(id);


--
-- Name: auditoria_asignaciones auditoria_asignaciones_usuario_aprobo_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.auditoria_asignaciones
    ADD CONSTRAINT auditoria_asignaciones_usuario_aprobo_fkey FOREIGN KEY (usuario_aprobo) REFERENCES public.usuarios(id);


--
-- Name: carga_academica carga_academica_docente_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.carga_academica
    ADD CONSTRAINT carga_academica_docente_id_fkey FOREIGN KEY (docente_id) REFERENCES public.usuarios(id);


--
-- Name: carga_academica carga_academica_salon_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.carga_academica
    ADD CONSTRAINT carga_academica_salon_id_fkey FOREIGN KEY (salon_id) REFERENCES public.salones(id);


--
-- Name: docente_materias docente_materias_materia_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.docente_materias
    ADD CONSTRAINT docente_materias_materia_id_fkey FOREIGN KEY (materia_id) REFERENCES public.materias(id) ON DELETE CASCADE;


--
-- Name: docente_materias docente_materias_usuario_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.docente_materias
    ADD CONSTRAINT docente_materias_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuarios(id) ON DELETE CASCADE;


--
-- Name: salones fk_bloque; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.salones
    ADD CONSTRAINT fk_bloque FOREIGN KEY (bloque_id) REFERENCES public.bloques(id);


--
-- Name: historial historial_docente_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.historial
    ADD CONSTRAINT historial_docente_id_fkey FOREIGN KEY (docente_id) REFERENCES public.usuarios(id);


--
-- Name: historial historial_materia_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.historial
    ADD CONSTRAINT historial_materia_id_fkey FOREIGN KEY (materia_id) REFERENCES public.materias(id);


--
-- Name: historial historial_salon_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.historial
    ADD CONSTRAINT historial_salon_id_fkey FOREIGN KEY (salon_id) REFERENCES public.salones(id);


--
-- Name: historial historial_solicitud_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.historial
    ADD CONSTRAINT historial_solicitud_id_fkey FOREIGN KEY (solicitud_id) REFERENCES public.solicitudes(id);


--
-- Name: horarios_fijos horarios_fijos_docente_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.horarios_fijos
    ADD CONSTRAINT horarios_fijos_docente_id_fkey FOREIGN KEY (docente_id) REFERENCES public.usuarios(id);


--
-- Name: horarios_fijos horarios_fijos_materia_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.horarios_fijos
    ADD CONSTRAINT horarios_fijos_materia_id_fkey FOREIGN KEY (materia_id) REFERENCES public.materias(id);


--
-- Name: horarios_fijos horarios_fijos_origen_asignacion_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.horarios_fijos
    ADD CONSTRAINT horarios_fijos_origen_asignacion_id_fkey FOREIGN KEY (origen_asignacion_id) REFERENCES public.asignaciones_propuestas(id);


--
-- Name: horarios_fijos horarios_fijos_salon_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.horarios_fijos
    ADD CONSTRAINT horarios_fijos_salon_id_fkey FOREIGN KEY (salon_id) REFERENCES public.salones(id);


--
-- Name: notificaciones notificaciones_solicitud_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notificaciones
    ADD CONSTRAINT notificaciones_solicitud_id_fkey FOREIGN KEY (solicitud_id) REFERENCES public.solicitudes(id);


--
-- Name: notificaciones notificaciones_usuario_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notificaciones
    ADD CONSTRAINT notificaciones_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuarios(id);


--
-- Name: solicitudes solicitudes_aprobado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.solicitudes
    ADD CONSTRAINT solicitudes_aprobado_por_fkey FOREIGN KEY (aprobado_por) REFERENCES public.usuarios(id);


--
-- Name: solicitudes solicitudes_docente_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.solicitudes
    ADD CONSTRAINT solicitudes_docente_id_fkey FOREIGN KEY (docente_id) REFERENCES public.usuarios(id);


--
-- Name: solicitudes solicitudes_materia_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.solicitudes
    ADD CONSTRAINT solicitudes_materia_id_fkey FOREIGN KEY (materia_id) REFERENCES public.materias(id);


--
-- Name: solicitudes solicitudes_salon_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.solicitudes
    ADD CONSTRAINT solicitudes_salon_id_fkey FOREIGN KEY (salon_id) REFERENCES public.salones(id);


--
-- Name: usuarios usuarios_rol_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.usuarios
    ADD CONSTRAINT usuarios_rol_id_fkey FOREIGN KEY (rol_id) REFERENCES public.roles(id);


--
-- PostgreSQL database dump complete
--

\unrestrict rnh9Y0xA9bPyYIRakiMO4Z2cvJGPI6HAReKfgjONSluzXKWWQgu7bvcnvyzp9I9

