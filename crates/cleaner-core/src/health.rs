use crate::model::{DiskHealthReport, HealthStatus, PhysicalDriveHealth};
use crate::scanner::list_disks;
use chrono::Utc;

#[cfg(target_os = "windows")]
mod win_native {
    use super::*;
    use crate::smart_parse::{
        parse_ata_smart_attributes, parse_nvme_identify_controller, parse_nvme_smart_log,
        ParsedSmartMetrics,
    };
    use std::ffi::c_void;
    use std::mem::{offset_of, size_of, zeroed};
    use std::ptr::{null, null_mut};

    type Handle = *mut c_void;
    type DriveIdentity = (String, Option<String>);
    type UsbNvmeResult = (ParsedSmartMetrics, Option<DriveIdentity>);

    const INVALID_HANDLE_VALUE: Handle = -1isize as Handle;
    const GENERIC_READ: u32 = 0x8000_0000;
    const GENERIC_WRITE: u32 = 0x4000_0000;
    const FILE_SHARE_READ: u32 = 0x0000_0001;
    const FILE_SHARE_WRITE: u32 = 0x0000_0002;
    const OPEN_EXISTING: u32 = 3;

    const IOCTL_SCSI_PASS_THROUGH_DIRECT: u32 = 0x0004_D014;
    const SCSI_IOCTL_DATA_IN: u8 = 1;
    const IOCTL_STORAGE_QUERY_PROPERTY: u32 = 0x002D_1400;
    const IOCTL_STORAGE_PREDICT_FAILURE: u32 = 0x002D_1100;
    const IOCTL_DISK_GET_LENGTH_INFO: u32 = 0x0007_405C;
    const IOCTL_DISK_GET_DRIVE_GEOMETRY_EX: u32 = 0x0007_00A0;
    const SMART_RCV_DRIVE_DATA: u32 = 0x0007_C088;

    const STORAGE_DEVICE_PROPERTY: u32 = 0;
    const STORAGE_DEVICE_SEEK_PENALTY_PROPERTY: u32 = 7;
    const STORAGE_ADAPTER_PROTOCOL_SPECIFIC_PROPERTY: u32 = 48;
    const STORAGE_DEVICE_PROTOCOL_SPECIFIC_PROPERTY: u32 = 49;
    const STORAGE_DEVICE_TEMPERATURE_PROPERTY: u32 = 53;

    const PROTOCOL_TYPE_NVME: u32 = 3;
    const NVME_DATA_TYPE_LOG_PAGE: u32 = 2;
    const NVME_LOG_PAGE_HEALTH_INFO: u32 = 0x02;

    const TOKEN_QUERY: u32 = 0x0008;
    const TOKEN_ELEVATION_CLASS: u32 = 20;

    #[link(name = "kernel32")]
    extern "system" {
        fn CreateFileW(
            lp_file_name: *const u16,
            dw_desired_access: u32,
            dw_share_mode: u32,
            lp_security_attributes: *const c_void,
            dw_creation_disposition: u32,
            dw_flags_and_attributes: u32,
            h_template_file: Handle,
        ) -> Handle;

        fn DeviceIoControl(
            h_device: Handle,
            dw_io_control_code: u32,
            lp_in_buffer: *const c_void,
            n_in_buffer_size: u32,
            lp_out_buffer: *mut c_void,
            n_out_buffer_size: u32,
            lp_bytes_returned: *mut u32,
            lp_overlapped: *mut c_void,
        ) -> i32;

        fn CloseHandle(h_object: Handle) -> i32;
        fn GetCurrentProcess() -> Handle;
    }

    #[link(name = "advapi32")]
    extern "system" {
        fn OpenProcessToken(
            process_handle: Handle,
            desired_access: u32,
            token_handle: *mut Handle,
        ) -> i32;

        fn GetTokenInformation(
            token_handle: Handle,
            token_information_class: u32,
            token_information: *mut c_void,
            token_information_length: u32,
            return_length: *mut u32,
        ) -> i32;
    }

    struct OwnedHandle(Handle);

    impl Drop for OwnedHandle {
        fn drop(&mut self) {
            if !self.0.is_null() && self.0 != INVALID_HANDLE_VALUE {
                unsafe {
                    CloseHandle(self.0);
                }
            }
        }
    }

    pub fn is_elevated() -> bool {
        unsafe {
            let mut token: Handle = null_mut();
            if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token) == 0 {
                return false;
            }
            let _guard = OwnedHandle(token);
            let mut elevation: u32 = 0;
            let mut ret_len: u32 = 0;
            let ok = GetTokenInformation(
                token,
                TOKEN_ELEVATION_CLASS,
                (&mut elevation as *mut u32).cast::<c_void>(),
                size_of::<u32>() as u32,
                &mut ret_len,
            );
            ok != 0 && elevation != 0
        }
    }

    fn open_physical_drive(index: u32) -> Option<(OwnedHandle, bool)> {
        let wide: Vec<u16> = format!(r"\\.\PhysicalDrive{index}")
            .encode_utf16()
            .chain(std::iter::once(0))
            .collect();

        // Try full read/write first (required for ATA SMART and NVMe Admin Log IOCTLs),
        // then GENERIC_READ, then metadata-only (0) which works without Admin privileges.
        for (access, has_read) in [
            (GENERIC_READ | GENERIC_WRITE, true),
            (GENERIC_READ, true),
            (0, false),
        ] {
            let handle = unsafe {
                CreateFileW(
                    wide.as_ptr(),
                    access,
                    FILE_SHARE_READ | FILE_SHARE_WRITE,
                    null(),
                    OPEN_EXISTING,
                    0,
                    null_mut(),
                )
            };
            if !handle.is_null() && handle != INVALID_HANDLE_VALUE {
                return Some((OwnedHandle(handle), has_read));
            }
        }
        None
    }

    #[repr(C)]
    struct StoragePropertyQuery {
        property_id: u32,
        query_type: u32,
        additional_parameters: [u8; 4],
    }

    #[repr(C)]
    struct StorageDeviceDescriptorHeader {
        version: u32,
        size: u32,
        device_type: u8,
        device_type_modifier: u8,
        removable_media: u8,
        command_queueing: u8,
        vendor_id_offset: u32,
        product_id_offset: u32,
        product_revision_offset: u32,
        serial_number_offset: u32,
        bus_type: u32,
        raw_properties_length: u32,
    }

    #[repr(C)]
    struct DeviceSeekPenaltyDescriptor {
        version: u32,
        size: u32,
        incurs_seek_penalty: u8,
    }

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct StorageProtocolSpecificData {
        protocol_type: u32,
        data_type: u32,
        protocol_data_request_value: u32,
        protocol_data_request_sub_value: u32,
        protocol_data_offset: u32,
        protocol_data_length: u32,
        fixed_protocol_return_data: u32,
        protocol_data_request_sub_value2: u32,
        protocol_data_request_sub_value3: u32,
        protocol_data_request_sub_value4: u32,
    }

    #[repr(C)]
    struct NvmeHealthQueryBuffer {
        property_id: u32,
        query_type: u32,
        protocol_data: StorageProtocolSpecificData,
        log_data: [u8; 512],
    }

    #[repr(C, packed)]
    struct SendCmdInParams {
        buffer_size: u32,
        features_reg: u8,
        sector_count_reg: u8,
        sector_number_reg: u8,
        cyl_low_reg: u8,
        cyl_high_reg: u8,
        drive_head_reg: u8,
        command_reg: u8,
        reserved: u8,
        drive_number: u8,
        reserved2: [u8; 3],
        dw_reserved: [u32; 4],
        buffer: [u8; 1],
    }

    fn read_c_string_at(buf: &[u8], offset: u32) -> Option<String> {
        let start = offset as usize;
        if start == 0 || start >= buf.len() {
            return None;
        }
        let end = buf[start..]
            .iter()
            .position(|&b| b == 0)
            .map(|p| start + p)
            .unwrap_or(buf.len());
        let s = String::from_utf8_lossy(&buf[start..end]).trim().to_string();
        if s.is_empty() {
            None
        } else {
            Some(s)
        }
    }

    fn bus_type_name(bus_type: u32) -> &'static str {
        match bus_type {
            0x01 => "SCSI",
            0x02 => "ATAPI",
            0x03 => "ATA",
            0x07 => "USB",
            0x08 => "RAID",
            0x0A => "SAS",
            0x0B => "SATA",
            0x0C => "SD",
            0x0D => "MMC",
            0x11 => "NVMe",
            _ => "Disk",
        }
    }

    fn query_device_descriptor(handle: Handle) -> Option<(String, Option<String>, u32)> {
        let query = StoragePropertyQuery {
            property_id: STORAGE_DEVICE_PROPERTY,
            query_type: 0,
            additional_parameters: [0; 4],
        };
        let mut out = vec![0u8; 1024];
        let mut returned: u32 = 0;

        let ok = unsafe {
            DeviceIoControl(
                handle,
                IOCTL_STORAGE_QUERY_PROPERTY,
                (&query as *const StoragePropertyQuery).cast::<c_void>(),
                size_of::<StoragePropertyQuery>() as u32,
                out.as_mut_ptr().cast::<c_void>(),
                out.len() as u32,
                &mut returned,
                null_mut(),
            )
        };
        if ok == 0 || (returned as usize) < size_of::<StorageDeviceDescriptorHeader>() {
            return None;
        }

        let header = unsafe { &*(out.as_ptr().cast::<StorageDeviceDescriptorHeader>()) };
        let vendor = read_c_string_at(&out, header.vendor_id_offset);
        let product = read_c_string_at(&out, header.product_id_offset);
        let serial = read_c_string_at(&out, header.serial_number_offset);

        let model = match (vendor, product) {
            (Some(v), Some(p)) => {
                if p.to_lowercase().starts_with(&v.to_lowercase()) {
                    p
                } else {
                    format!("{v} {p}")
                }
            }
            (None, Some(p)) => p,
            (Some(v), None) => v,
            (None, None) => "Physical Drive".to_string(),
        };

        Some((model, serial, header.bus_type))
    }

    fn query_incurs_seek_penalty(handle: Handle) -> Option<bool> {
        let query = StoragePropertyQuery {
            property_id: STORAGE_DEVICE_SEEK_PENALTY_PROPERTY,
            query_type: 0,
            additional_parameters: [0; 4],
        };
        let mut desc: DeviceSeekPenaltyDescriptor = unsafe { zeroed() };
        let mut returned: u32 = 0;
        let ok = unsafe {
            DeviceIoControl(
                handle,
                IOCTL_STORAGE_QUERY_PROPERTY,
                (&query as *const StoragePropertyQuery).cast::<c_void>(),
                size_of::<StoragePropertyQuery>() as u32,
                (&mut desc as *mut DeviceSeekPenaltyDescriptor).cast::<c_void>(),
                size_of::<DeviceSeekPenaltyDescriptor>() as u32,
                &mut returned,
                null_mut(),
            )
        };
        if ok != 0 && (returned as usize) >= size_of::<DeviceSeekPenaltyDescriptor>() {
            Some(desc.incurs_seek_penalty != 0)
        } else {
            None
        }
    }

    fn query_disk_size_bytes(handle: Handle) -> u64 {
        let mut length: i64 = 0;
        let mut returned: u32 = 0;
        let ok = unsafe {
            DeviceIoControl(
                handle,
                IOCTL_DISK_GET_LENGTH_INFO,
                null(),
                0,
                (&mut length as *mut i64).cast::<c_void>(),
                size_of::<i64>() as u32,
                &mut returned,
                null_mut(),
            )
        };
        if ok != 0 && length > 0 {
            return length as u64;
        }

        // Fallback to IOCTL_DISK_GET_DRIVE_GEOMETRY_EX (DiskSize is i64 at byte offset 24)
        let mut geom_buf = [0u8; 64];
        let ok2 = unsafe {
            DeviceIoControl(
                handle,
                IOCTL_DISK_GET_DRIVE_GEOMETRY_EX,
                null(),
                0,
                geom_buf.as_mut_ptr().cast::<c_void>(),
                geom_buf.len() as u32,
                &mut returned,
                null_mut(),
            )
        };
        if ok2 != 0 && returned >= 32 {
            let bytes = i64::from_le_bytes(geom_buf[24..32].try_into().unwrap_or([0; 8]));
            if bytes > 0 {
                return bytes as u64;
            }
        }
        0
    }

    fn query_storage_temperature(handle: Handle) -> Option<i32> {
        let query = StoragePropertyQuery {
            property_id: STORAGE_DEVICE_TEMPERATURE_PROPERTY,
            query_type: 0,
            additional_parameters: [0; 4],
        };
        let mut out = [0u8; 256];
        let mut returned: u32 = 0;
        let ok = unsafe {
            DeviceIoControl(
                handle,
                IOCTL_STORAGE_QUERY_PROPERTY,
                (&query as *const StoragePropertyQuery).cast::<c_void>(),
                size_of::<StoragePropertyQuery>() as u32,
                out.as_mut_ptr().cast::<c_void>(),
                out.len() as u32,
                &mut returned,
                null_mut(),
            )
        };
        // STORAGE_TEMPERATURE_DATA_DESCRIPTOR:
        // offset 12: InfoCount (u16), offset 24: TemperatureInfo[0] { Index: u16, Temperature: i16, ... }
        if ok != 0 && returned >= 28 {
            let info_count = u16::from_le_bytes([out[12], out[13]]);
            if info_count > 0 {
                let temp = i16::from_le_bytes([out[26], out[27]]);
                if (1..=125).contains(&temp) {
                    return Some(i32::from(temp));
                }
            }
        }
        None
    }

    fn query_nvme_health_log(handle: Handle) -> Option<ParsedSmartMetrics> {
        // Try both AdapterProtocolSpecific (48) and DeviceProtocolSpecific (49),
        // with SubValue 0 and 0xFFFF_FFFF (driver-dependent across stornvme / OEM NVMe drivers).
        for prop_id in [
            STORAGE_ADAPTER_PROTOCOL_SPECIFIC_PROPERTY,
            STORAGE_DEVICE_PROTOCOL_SPECIFIC_PROPERTY,
        ] {
            for sub_val in [0u32, 0xFFFF_FFFFu32] {
                let mut buf = NvmeHealthQueryBuffer {
                    property_id: prop_id,
                    query_type: 0,
                    protocol_data: StorageProtocolSpecificData {
                        protocol_type: PROTOCOL_TYPE_NVME,
                        data_type: NVME_DATA_TYPE_LOG_PAGE,
                        protocol_data_request_value: NVME_LOG_PAGE_HEALTH_INFO,
                        protocol_data_request_sub_value: sub_val,
                        protocol_data_offset: size_of::<StorageProtocolSpecificData>() as u32,
                        protocol_data_length: 512,
                        fixed_protocol_return_data: 0,
                        protocol_data_request_sub_value2: 0,
                        protocol_data_request_sub_value3: 0,
                        protocol_data_request_sub_value4: 0,
                    },
                    log_data: [0u8; 512],
                };
                let mut returned: u32 = 0;
                let buf_size = size_of::<NvmeHealthQueryBuffer>() as u32;
                let ok = unsafe {
                    DeviceIoControl(
                        handle,
                        IOCTL_STORAGE_QUERY_PROPERTY,
                        (&buf as *const NvmeHealthQueryBuffer).cast::<c_void>(),
                        buf_size,
                        (&mut buf as *mut NvmeHealthQueryBuffer).cast::<c_void>(),
                        buf_size,
                        &mut returned,
                        null_mut(),
                    )
                };
                if ok != 0 && returned >= 200 {
                    if let Some(parsed) = parse_nvme_smart_log(&buf.log_data) {
                        return Some(parsed);
                    }
                }
            }
        }
        None
    }

    fn query_ata_smart_attributes(handle: Handle, drive_idx: u32) -> Option<ParsedSmartMetrics> {
        let in_params = SendCmdInParams {
            buffer_size: 512,
            features_reg: 0xD0, // READ_ATTRIBUTES
            sector_count_reg: 1,
            sector_number_reg: 1,
            cyl_low_reg: 0x4F,
            cyl_high_reg: 0xC2,
            drive_head_reg: 0xA0,
            command_reg: 0xB0, // SMART_CMD
            reserved: 0,
            drive_number: drive_idx as u8,
            reserved2: [0; 3],
            dw_reserved: [0; 4],
            buffer: [0; 1],
        };
        let mut out = [0u8; 528]; // 16-byte SENDCMDOUTPARAMS header + 512 bytes SMART data
        let mut returned: u32 = 0;

        let ok = unsafe {
            DeviceIoControl(
                handle,
                SMART_RCV_DRIVE_DATA,
                (&in_params as *const SendCmdInParams).cast::<c_void>(),
                size_of::<SendCmdInParams>() as u32,
                out.as_mut_ptr().cast::<c_void>(),
                out.len() as u32,
                &mut returned,
                null_mut(),
            )
        };
        if ok != 0 && returned >= 380 {
            if let Some(parsed) = parse_ata_smart_attributes(&out[16..528]) {
                return Some(parsed);
            }
        }
        None
    }

    #[repr(C)]
    struct ScsiPassThroughDirect {
        length: u16,
        scsi_status: u8,
        path_id: u8,
        target_id: u8,
        lun: u8,
        cdb_length: u8,
        sense_info_length: u8,
        data_in: u8,
        data_transfer_length: u32,
        time_out_value: u32,
        data_buffer: *mut c_void,
        sense_info_offset: u32,
        cdb: [u8; 16],
    }

    #[repr(C)]
    struct ScsiPassThroughDirectWithBuffer {
        sptd: ScsiPassThroughDirect,
        sense: [u8; 32],
    }

    fn scsi_pass_through_in(handle: Handle, cdb: &[u8], out_buf: &mut [u8]) -> bool {
        if cdb.len() > 16 || out_buf.is_empty() {
            return false;
        }
        let mut cdb_arr = [0u8; 16];
        cdb_arr[..cdb.len()].copy_from_slice(cdb);

        let mut req = ScsiPassThroughDirectWithBuffer {
            sptd: ScsiPassThroughDirect {
                length: size_of::<ScsiPassThroughDirect>() as u16,
                scsi_status: 0,
                path_id: 0,
                target_id: 0,
                lun: 0,
                cdb_length: cdb.len() as u8,
                sense_info_length: 32,
                data_in: SCSI_IOCTL_DATA_IN,
                data_transfer_length: out_buf.len() as u32,
                time_out_value: 5,
                data_buffer: out_buf.as_mut_ptr().cast::<c_void>(),
                sense_info_offset: offset_of!(ScsiPassThroughDirectWithBuffer, sense) as u32,
                cdb: cdb_arr,
            },
            sense: [0u8; 32],
        };

        let mut returned: u32 = 0;
        let ok = unsafe {
            DeviceIoControl(
                handle,
                IOCTL_SCSI_PASS_THROUGH_DIRECT,
                (&req as *const ScsiPassThroughDirectWithBuffer).cast::<c_void>(),
                size_of::<ScsiPassThroughDirectWithBuffer>() as u32,
                (&mut req as *mut ScsiPassThroughDirectWithBuffer).cast::<c_void>(),
                size_of::<ScsiPassThroughDirectWithBuffer>() as u32,
                &mut returned,
                null_mut(),
            )
        };
        ok != 0 && req.sptd.scsi_status == 0
    }

    /// Queries NVMe SMART Health Log (0x02) + Identify Controller (0x06) via ASMedia USB-to-NVMe bridge (0xE6).
    /// Covers ASUS ROG Strix Arion (ROG ESD-S1C / ASM2362), ASM2364, ASM2464 enclosures.
    /// CDB layout (smartmontools sntasmedia):
    ///   cdb[0]=0xE6, cdb[1]=opcode, cdb[3]=cdw10[7:0], cdb[6..7]=cdw10[31:16],
    ///   cdb[8..11]=cdw13 (0), cdb[12..15]=cdw12 (0).
    fn query_usb_asmedia_nvme(handle: Handle) -> Option<UsbNvmeResult> {
        for numdl_pair in [[0x00u8, 0x7Fu8], [0x7Fu8, 0x00u8]] {
            let cdb = [
                0xE6, // ASMedia NVMe pass-through
                0x02, // NVMe Admin Opcode: Get Log Page
                0x00,
                0x02, // CDW10[7:0]: Log Page ID = 0x02 (SMART / Health)
                0x00,
                0x00,
                numdl_pair[0],
                numdl_pair[1], // CDW10 upper word: NUMDL = 127 dwords (512 bytes)
                0x00,
                0x00,
                0x00,
                0x00, // CDW13 = 0
                0x00,
                0x00,
                0x00,
                0x00, // CDW12 = 0
            ];
            let mut log = [0u8; 512];
            if scsi_pass_through_in(handle, &cdb, &mut log) {
                if let Some(parsed) = parse_nvme_smart_log(&log) {
                    // Also attempt Identify Controller (opcode 0x06, CNS = 0x01) for real internal SSD model/serial
                    let id_cdb = [
                        0xE6, 0x06, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
                        0x00, 0x00, 0x00, 0x00,
                    ];
                    let mut id_buf = [0u8; 4096];
                    let identity = if scsi_pass_through_in(handle, &id_cdb, &mut id_buf) {
                        parse_nvme_identify_controller(&id_buf)
                    } else {
                        None
                    };
                    return Some((parsed, identity));
                }
            }
        }
        None
    }

    /// Queries NVMe SMART Health Log via Realtek RTL9210 / RTL9210B USB-to-NVMe bridge (0xE4).
    fn query_usb_realtek_nvme(handle: Handle) -> Option<UsbNvmeResult> {
        // Realtek 0xE4 CDB: byte 0 = 0xE4, bytes 1..2 = transfer len LE (512 = 0x0200),
        // byte 3 = NVMe opcode (0x02 Get Log Page), byte 4 = Log Page ID (0x02)
        let cdb = [
            0xE4, 0x00, 0x02, 0x02, 0x02, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
            0x00, 0x00,
        ];
        let mut log = [0u8; 512];
        if scsi_pass_through_in(handle, &cdb, &mut log) {
            if let Some(parsed) = parse_nvme_smart_log(&log) {
                let id_cdb = [
                    0xE4, 0x00, 0x10, 0x06, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
                    0x00, 0x00, 0x00,
                ];
                let mut id_buf = [0u8; 4096];
                let identity = if scsi_pass_through_in(handle, &id_cdb, &mut id_buf) {
                    parse_nvme_identify_controller(&id_buf)
                } else {
                    None
                };
                return Some((parsed, identity));
            }
        }
        None
    }

    /// Queries ATA SMART Attributes via standard SAT ATA PASS-THROUGH(16) (0x85).
    /// Covers USB-to-SATA external HDDs & SSDs (WD, Seagate, Samsung T5, Crucial, Orico/Ugreen SATA).
    fn query_usb_sat_ata(handle: Handle) -> Option<ParsedSmartMetrics> {
        let cdb = [
            0x85, // ATA PASS-THROUGH (16)
            0x08, // protocol = PIO Data-In (4 << 1)
            0x0E, // t_dir=1 (from device), byt_blok=1, t_length=2 (sector count)
            0x00,
            0xD0, // FEATURES = SMART READ DATA (0xD0)
            0x00,
            0x01, // SECTOR_COUNT = 1
            0x00,
            0x00, // LBA_LOW
            0x00,
            0x4F, // LBA_MID = SMART_CYL_LOW
            0x00,
            0xC2, // LBA_HIGH = SMART_CYL_HI
            0x00, // DEVICE
            0xB0, // COMMAND = SMART_CMD
            0x00, // CONTROL
        ];
        let mut data = [0u8; 512];
        if scsi_pass_through_in(handle, &cdb, &mut data) {
            if let Some(parsed) = parse_ata_smart_attributes(&data) {
                return Some(parsed);
            }
        }
        None
    }

    fn query_predict_failure(handle: Handle) -> Option<(HealthStatus, Option<ParsedSmartMetrics>)> {
        // STORAGE_PREDICT_FAILURE: u32 PredictFailure + [u8; 512] VendorSpecific
        let mut out = [0u8; 516];
        let mut returned: u32 = 0;
        let ok = unsafe {
            DeviceIoControl(
                handle,
                IOCTL_STORAGE_PREDICT_FAILURE,
                null(),
                0,
                out.as_mut_ptr().cast::<c_void>(),
                out.len() as u32,
                &mut returned,
                null_mut(),
            )
        };
        if ok != 0 && returned >= 4 {
            let predict = u32::from_le_bytes([out[0], out[1], out[2], out[3]]);
            let status = if predict != 0 {
                HealthStatus::Critical
            } else {
                HealthStatus::Healthy
            };
            let ata = if returned >= 370 {
                parse_ata_smart_attributes(&out[4..516])
            } else {
                None
            };
            return Some((status, ata));
        }
        None
    }

    pub fn collect_drives() -> Vec<PhysicalDriveHealth> {
        let mut drives = Vec::new();
        let mut consecutive_misses = 0;

        for idx in 0..16u32 {
            let Some((handle, _has_read)) = open_physical_drive(idx) else {
                consecutive_misses += 1;
                if consecutive_misses >= 4 && !drives.is_empty() {
                    break;
                }
                continue;
            };
            consecutive_misses = 0;

            let Some((model, serial_number, bus_code)) = query_device_descriptor(handle.0) else {
                continue;
            };

            let bus_str = bus_type_name(bus_code).to_string();
            let seek_penalty = query_incurs_seek_penalty(handle.0);
            let media_type = if bus_code == 0x11 {
                "NVMe".to_string()
            } else if bus_code == 0x07 {
                "USB".to_string()
            } else {
                match seek_penalty {
                    Some(false) => "SSD".to_string(),
                    Some(true) => "HDD".to_string(),
                    None => bus_str.clone(),
                }
            };

            let size_bytes = query_disk_size_bytes(handle.0);
            let direct_temp = query_storage_temperature(handle.0);
            let mut final_model = model;
            let mut final_serial = serial_number;
            let mut source_override: Option<String> = None;

            // Try protocol-appropriate native SMART path:
            // - NVMe internal: Win32 NVMe Health Log IOCTL
            // - USB external (bus 0x07): USB-NVMe (ASMedia 0xE6, Realtek 0xE4), USB-SATA (SAT 0x85), then standard IOCTLs
            // - SATA/ATA internal: ATA SMART, SAT 0x85, then NVMe fallback
            let mut smart = if bus_code == 0x11 {
                query_nvme_health_log(handle.0)
                    .or_else(|| query_ata_smart_attributes(handle.0, idx))
            } else if bus_code == 0x07 {
                if let Some((m, identity)) = query_usb_asmedia_nvme(handle.0) {
                    source_override = Some("Native USB-NVMe (ASMedia)".to_string());
                    if let Some((inner_model, inner_serial)) = identity {
                        final_model = format!("{inner_model} ({final_model})");
                        if inner_serial.is_some() {
                            final_serial = inner_serial;
                        }
                    }
                    Some(m)
                } else if let Some((m, identity)) = query_usb_realtek_nvme(handle.0) {
                    source_override = Some("Native USB-NVMe (Realtek)".to_string());
                    if let Some((inner_model, inner_serial)) = identity {
                        final_model = format!("{inner_model} ({final_model})");
                        if inner_serial.is_some() {
                            final_serial = inner_serial;
                        }
                    }
                    Some(m)
                } else if let Some(m) = query_usb_sat_ata(handle.0) {
                    source_override = Some("Native USB-SATA (SAT)".to_string());
                    Some(m)
                } else {
                    query_nvme_health_log(handle.0)
                        .or_else(|| query_ata_smart_attributes(handle.0, idx))
                }
            } else {
                query_ata_smart_attributes(handle.0, idx)
                    .or_else(|| {
                        query_usb_sat_ata(handle.0).inspect(|_| {
                            source_override = Some("Native Win32 SAT Pass-Through".to_string());
                        })
                    })
                    .or_else(|| query_nvme_health_log(handle.0))
            };

            let mut health_status = smart
                .as_ref()
                .and_then(|s| s.health_status)
                .unwrap_or(HealthStatus::Unknown);
            let mut smart_status_raw = smart
                .as_ref()
                .and_then(|s| s.smart_status_raw.clone())
                .unwrap_or_else(|| "Unknown".to_string());

            if let Some((predict_status, predict_ata)) = query_predict_failure(handle.0) {
                if smart.is_none() {
                    smart = predict_ata;
                }
                if predict_status == HealthStatus::Critical {
                    health_status = HealthStatus::Critical;
                    smart_status_raw = "Predict Failure".to_string();
                } else if health_status == HealthStatus::Unknown {
                    health_status = HealthStatus::Healthy;
                    smart_status_raw = "Healthy".to_string();
                }
            }

            let temperature_c = smart
                .as_ref()
                .and_then(|s| s.temperature_c)
                .or(direct_temp);
            let wear_percent = smart.as_ref().and_then(|s| s.wear_percent);
            let power_on_hours = smart.as_ref().and_then(|s| s.power_on_hours);
            let media_errors = smart.as_ref().and_then(|s| s.media_errors);

            let source = if let Some(src) = source_override {
                src
            } else if smart.is_some() {
                if bus_code == 0x11 {
                    "Native Win32 NVMe IOCTL".to_string()
                } else {
                    "Native Win32 ATA SMART".to_string()
                }
            } else {
                "Native Win32 Storage API".to_string()
            };

            drives.push(PhysicalDriveHealth {
                id: format!("win-physical-{idx}"),
                model: final_model,
                serial_number: final_serial,
                media_type,
                bus_type: Some(bus_str),
                size_bytes,
                health_status,
                smart_status_raw,
                temperature_c,
                wear_percent,
                power_on_hours,
                read_errors: media_errors,
                write_errors: None,
                source,
            });
        }

        drives
    }
}

#[cfg(target_os = "macos")]
mod mac_native {
    use super::*;
    use std::process::Command;

    pub fn is_elevated() -> bool {
        true
    }

    fn parse_ioreg_u64(text: &str, key: &str) -> Option<u64> {
        for line in text.lines() {
            if let Some(idx) = line.find(key) {
                let after = &line[idx + key.len()..];
                if let Some(eq) = after.find('=') {
                    let num_part = after[eq + 1..]
                        .trim()
                        .trim_end_matches(',')
                        .trim();
                    if let Ok(v) = num_part.parse::<u64>() {
                        return Some(v);
                    }
                }
            }
        }
        None
    }

    pub fn collect_drives() -> Vec<PhysicalDriveHealth> {
        let mut drives = Vec::new();
        let ioreg_text = Command::new("ioreg")
            .args(["-rn", "AppleNVMeSMARTUserClient"])
            .output()
            .ok()
            .map(|o| String::from_utf8_lossy(&o.stdout).to_string())
            .unwrap_or_default();

        let smart_temp_k = parse_ioreg_u64(&ioreg_text, "\"Temperature\"");
        let smart_wear = parse_ioreg_u64(&ioreg_text, "\"Percentage Used\"").map(|v| v.min(100) as u8);
        let smart_poh = parse_ioreg_u64(&ioreg_text, "\"Power On Hours\"");
        let smart_errors = parse_ioreg_u64(&ioreg_text, "\"Media Errors\"");
        let smart_temp_c = smart_temp_k.and_then(|k| {
            if (200..=450).contains(&k) {
                Some(k as i32 - 273)
            } else if (1..=120).contains(&k) {
                Some(k as i32)
            } else {
                None
            }
        });

        for idx in 0..8 {
            let dev = format!("/dev/disk{idx}");
            let Ok(out) = Command::new("diskutil").args(["info", &dev]).output() else {
                break;
            };
            if !out.status.success() {
                continue;
            }
            let text = String::from_utf8_lossy(&out.stdout);
            let mut is_virtual = false;
            let mut is_whole = false;
            let mut model = format!("macOS Disk {idx}");
            let mut bus_type = None;
            let mut media_type = "Disk".to_string();
            let mut size_bytes = 0u64;
            let mut smart_raw = "Unknown".to_string();

            for line in text.lines() {
                if let Some((k, v)) = line.split_once(':') {
                    let key = k.trim();
                    let val = v.trim();
                    match key {
                        "Virtual" => is_virtual = val.eq_ignore_ascii_case("Yes"),
                        "Whole" => is_whole = val.eq_ignore_ascii_case("Yes"),
                        "Device / Media Name" if !val.is_empty() => model = val.to_string(),
                        "Protocol" if !val.is_empty() => bus_type = Some(val.to_string()),
                        "Solid State" => {
                            media_type = if val.eq_ignore_ascii_case("Yes") {
                                "SSD".to_string()
                            } else {
                                "HDD".to_string()
                            };
                        }
                        "SMART Status" if !val.is_empty() => smart_raw = val.to_string(),
                        "Disk Size" => {
                            if let Some(start) = val.find('(') {
                                if let Some(end) = val[start + 1..].find(" Bytes") {
                                    if let Ok(bytes) =
                                        val[start + 1..start + 1 + end].trim().parse::<u64>()
                                    {
                                        size_bytes = bytes;
                                    }
                                }
                            }
                        }
                        _ => {}
                    }
                }
            }

            if is_virtual || !is_whole {
                continue;
            }

            let is_nvme = bus_type
                .as_deref()
                .is_some_and(|b| b.contains("NVMe") || b.contains("Apple Fabric"));
            if is_nvme {
                media_type = "NVMe".to_string();
            } else if bus_type.as_deref().is_some_and(|b| b.eq_ignore_ascii_case("USB")) {
                media_type = "USB".to_string();
            }

            let health_status = if smart_raw.eq_ignore_ascii_case("Verified") {
                HealthStatus::Healthy
            } else if smart_raw.to_lowercase().contains("fail") {
                HealthStatus::Critical
            } else {
                HealthStatus::Unknown
            };

            drives.push(PhysicalDriveHealth {
                id: format!("mac-{dev}"),
                model,
                serial_number: None,
                media_type,
                bus_type,
                size_bytes,
                health_status,
                smart_status_raw: smart_raw,
                temperature_c: if is_nvme && idx == 0 { smart_temp_c } else { None },
                wear_percent: if is_nvme && idx == 0 { smart_wear } else { None },
                power_on_hours: if is_nvme && idx == 0 { smart_poh } else { None },
                read_errors: if is_nvme && idx == 0 { smart_errors } else { None },
                write_errors: None,
                source: "Native macOS IOKit / diskutil".to_string(),
            });
        }
        drives
    }
}

#[cfg(target_os = "linux")]
mod linux_native {
    use super::*;
    use crate::smart_parse::{
        parse_ata_smart_attributes, parse_nvme_smart_log, ParsedSmartMetrics,
    };
    use std::ffi::{c_ulong, c_void};
    use std::fs::{self, OpenOptions};
    use std::os::unix::io::AsRawFd;

    pub fn is_elevated() -> bool {
        unsafe { libc_geteuid() == 0 }
    }

    extern "C" {
        #[link_name = "geteuid"]
        fn libc_geteuid() -> u32;
        #[link_name = "ioctl"]
        fn libc_ioctl(fd: i32, request: c_ulong, ...) -> i32;
    }

    // NVME_IOCTL_ADMIN_CMD = _IOWR('N', 0x41, struct nvme_admin_cmd) = 0xC0484E41
    const NVME_IOCTL_ADMIN_CMD: c_ulong = 0xC048_4E41;
    // SG_IO = 0x2285
    const SG_IO: c_ulong = 0x2285;
    const SG_DXFER_FROM_DEV: i32 = -3;

    #[repr(C)]
    struct SgIoHdr {
        interface_id: i32,
        dxfer_direction: i32,
        cmd_len: u8,
        mx_sb_len: u8,
        iovec_count: u16,
        dxfer_len: u32,
        dxferp: *mut c_void,
        cmdp: *const u8,
        sbp: *mut u8,
        timeout: u32,
        flags: u32,
        pack_id: i32,
        usr_ptr: *mut c_void,
        status: u8,
        masked_status: u8,
        msg_status: u8,
        sb_len_wr: u8,
        host_status: u16,
        driver_status: u16,
        resid: i32,
        duration: u32,
        info: u32,
    }

    fn linux_sg_io_in(fd: i32, cdb: &[u8], out_buf: &mut [u8]) -> bool {
        let mut sense = [0u8; 32];
        let mut hdr = SgIoHdr {
            interface_id: b'S' as i32,
            dxfer_direction: SG_DXFER_FROM_DEV,
            cmd_len: cdb.len() as u8,
            mx_sb_len: sense.len() as u8,
            iovec_count: 0,
            dxfer_len: out_buf.len() as u32,
            dxferp: out_buf.as_mut_ptr().cast::<c_void>(),
            cmdp: cdb.as_ptr(),
            sbp: sense.as_mut_ptr(),
            timeout: 5000,
            flags: 0,
            pack_id: 0,
            usr_ptr: std::ptr::null_mut(),
            status: 0,
            masked_status: 0,
            msg_status: 0,
            sb_len_wr: 0,
            host_status: 0,
            driver_status: 0,
            resid: 0,
            duration: 0,
            info: 0,
        };
        let rc = unsafe { libc_ioctl(fd, SG_IO, &mut hdr) };
        rc == 0 && hdr.status == 0 && hdr.host_status == 0 && hdr.driver_status == 0
    }

    fn query_linux_usb_or_sat_smart(block_name: &str) -> Option<(ParsedSmartMetrics, &'static str)> {
        let file = OpenOptions::new()
            .read(true)
            .open(format!("/dev/{block_name}"))
            .ok()?;
        let fd = file.as_raw_fd();

        // 1. ASMedia USB-NVMe (0xE6)
        let asm_cdb = [
            0xE6, 0x02, 0x00, 0x02, 0x00, 0x00, 0x00, 0x7F, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
            0x00, 0x00,
        ];
        let mut buf = [0u8; 512];
        if linux_sg_io_in(fd, &asm_cdb, &mut buf) {
            if let Some(m) = parse_nvme_smart_log(&buf) {
                return Some((m, "Native Linux USB-NVMe (ASMedia)"));
            }
        }

        // 2. Realtek USB-NVMe (0xE4)
        let rtk_cdb = [
            0xE4, 0x00, 0x02, 0x02, 0x02, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
            0x00, 0x00,
        ];
        buf.fill(0);
        if linux_sg_io_in(fd, &rtk_cdb, &mut buf) {
            if let Some(m) = parse_nvme_smart_log(&buf) {
                return Some((m, "Native Linux USB-NVMe (Realtek)"));
            }
        }

        // 3. SAT ATA PASS-THROUGH(16) (0x85)
        let sat_cdb = [
            0x85, 0x08, 0x0E, 0x00, 0xD0, 0x00, 0x01, 0x00, 0x00, 0x00, 0x4F, 0x00, 0xC2, 0x00,
            0xB0, 0x00,
        ];
        buf.fill(0);
        if linux_sg_io_in(fd, &sat_cdb, &mut buf) {
            if let Some(m) = parse_ata_smart_attributes(&buf) {
                return Some((m, "Native Linux SAT (SG_IO)"));
            }
        }
        None
    }

    #[repr(C)]
    struct NvmeAdminCmd {
        opcode: u8,
        flags: u8,
        rsvd1: u16,
        nsid: u32,
        cdw2: u32,
        cdw3: u32,
        metadata: u64,
        addr: u64,
        metadata_len: u32,
        data_len: u32,
        cdw10: u32,
        cdw11: u32,
        cdw12: u32,
        cdw13: u32,
        cdw14: u32,
        cdw15: u32,
        timeout_ms: u32,
        result: u32,
    }

    fn query_linux_nvme_smart(block_name: &str) -> Option<crate::smart_parse::ParsedSmartMetrics> {
        // Convert e.g. nvme0n1 or nvme0c0n1 -> /dev/nvme0
        let digits: String = block_name
            .strip_prefix("nvme")?
            .chars()
            .take_while(|c| c.is_ascii_digit())
            .collect();
        if digits.is_empty() {
            return None;
        }
        let dev_path = format!("/dev/nvme{digits}");
        let file = OpenOptions::new().read(true).open(&dev_path).ok()?;
        let mut log = [0u8; 512];
        // Get Log Page (opcode 0x02), LID 0x02 (SMART/Health), NUMDL = 127 dwords (512 bytes)
        let mut cmd = NvmeAdminCmd {
            opcode: 0x02,
            flags: 0,
            rsvd1: 0,
            nsid: 0xFFFF_FFFF,
            cdw2: 0,
            cdw3: 0,
            metadata: 0,
            addr: log.as_mut_ptr() as u64,
            metadata_len: 0,
            data_len: 512,
            cdw10: 0x02 | (127u32 << 16),
            cdw11: 0,
            cdw12: 0,
            cdw13: 0,
            cdw14: 0,
            cdw15: 0,
            timeout_ms: 0,
            result: 0,
        };
        let rc = unsafe { libc_ioctl(file.as_raw_fd(), NVME_IOCTL_ADMIN_CMD, &mut cmd) };
        if rc == 0 {
            parse_nvme_smart_log(&log)
        } else {
            None
        }
    }

    pub fn collect_drives() -> Vec<PhysicalDriveHealth> {
        let mut drives = Vec::new();
        let Ok(entries) = fs::read_dir("/sys/block") else {
            return drives;
        };

        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if name.starts_with("loop")
                || name.starts_with("ram")
                || name.starts_with("zram")
                || name.starts_with("dm-")
                || name.starts_with("sr")
            {
                continue;
            }
            let base = entry.path();
            let sectors: u64 = fs::read_to_string(base.join("size"))
                .ok()
                .and_then(|s| s.trim().parse().ok())
                .unwrap_or(0);
            let size_bytes = sectors.saturating_mul(512);
            if size_bytes == 0 {
                continue;
            }

            let model = fs::read_to_string(base.join("device/model"))
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|_| format!("/dev/{name}"));

            let serial_number = fs::read_to_string(base.join("device/serial"))
                .ok()
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());

            let rotational = fs::read_to_string(base.join("queue/rotational"))
                .ok()
                .map(|s| s.trim().to_string());

            let is_nvme = name.starts_with("nvme");
            let is_usb = fs::canonicalize(base.join("device"))
                .ok()
                .is_some_and(|p| p.to_string_lossy().contains("/usb"));

            let (media_type, bus_type) = if is_usb {
                ("USB".to_string(), Some("USB".to_string()))
            } else if is_nvme {
                ("NVMe".to_string(), Some("NVMe".to_string()))
            } else if rotational.as_deref() == Some("0") {
                ("SSD".to_string(), Some("SATA".to_string()))
            } else {
                ("HDD".to_string(), Some("SATA".to_string()))
            };

            let mut hwmon_temp = None;
            let hwmon_dir = base.join("device/hwmon");
            if hwmon_dir.is_dir() {
                if let Ok(hw_entries) = fs::read_dir(&hwmon_dir) {
                    for hw in hw_entries.flatten() {
                        if let Ok(raw_t) = fs::read_to_string(hw.path().join("temp1_input")) {
                            if let Ok(milli_c) = raw_t.trim().parse::<i32>() {
                                hwmon_temp = Some(milli_c / 1000);
                                break;
                            }
                        }
                    }
                }
            }

            let (smart, linux_src) = if is_nvme {
                match query_linux_nvme_smart(&name) {
                    Some(m) => (Some(m), "Native Linux NVMe ioctl"),
                    None => (None, "Native Linux sysfs"),
                }
            } else {
                match query_linux_usb_or_sat_smart(&name) {
                    Some((m, src)) => (Some(m), src),
                    None => (None, "Native Linux sysfs"),
                }
            };

            drives.push(PhysicalDriveHealth {
                id: format!("linux-{name}"),
                model,
                serial_number,
                media_type,
                bus_type,
                size_bytes,
                health_status: smart
                    .as_ref()
                    .and_then(|s| s.health_status)
                    .unwrap_or(HealthStatus::Unknown),
                smart_status_raw: smart
                    .as_ref()
                    .and_then(|s| s.smart_status_raw.clone())
                    .unwrap_or_else(|| "Requires root for full S.M.A.R.T.".to_string()),
                temperature_c: smart.as_ref().and_then(|s| s.temperature_c).or(hwmon_temp),
                wear_percent: smart.as_ref().and_then(|s| s.wear_percent),
                power_on_hours: smart.as_ref().and_then(|s| s.power_on_hours),
                read_errors: smart.as_ref().and_then(|s| s.media_errors),
                write_errors: None,
                source: linux_src.to_string(),
            });
        }
        drives
    }
}

pub fn is_elevated() -> bool {
    #[cfg(target_os = "windows")]
    {
        win_native::is_elevated()
    }
    #[cfg(target_os = "macos")]
    {
        mac_native::is_elevated()
    }
    #[cfg(target_os = "linux")]
    {
        linux_native::is_elevated()
    }
}

pub fn collect_disk_health() -> DiskHealthReport {
    let volumes = list_disks();
    let elevated = is_elevated();

    #[cfg(target_os = "windows")]
    let drives = win_native::collect_drives();

    #[cfg(target_os = "macos")]
    let drives = mac_native::collect_drives();

    #[cfg(target_os = "linux")]
    let drives = linux_native::collect_drives();

    // Trigger elevation hint if ANY connected drive (e.g. external USB SSD/HDD or SATA)
    // is missing deep S.M.A.R.T. sensors while running without Administrator/root privileges.
    let missing_deep_sensors = drives.is_empty()
        || drives.iter().any(|d| {
            d.temperature_c.is_none() && d.wear_percent.is_none() && d.power_on_hours.is_none()
        });

    let elevated_hint = if missing_deep_sensors && !elevated {
        #[cfg(target_os = "windows")]
        {
            Some("elevate_windows".to_string())
        }
        #[cfg(target_os = "linux")]
        {
            Some("elevate_linux".to_string())
        }
        #[cfg(target_os = "macos")]
        {
            None
        }
    } else {
        None
    };

    DiskHealthReport {
        drives,
        volumes,
        is_elevated: elevated,
        elevated_hint,
        checked_at: Utc::now().to_rfc3339(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn collects_native_disk_health_without_panicking() {
        let report = collect_disk_health();
        println!(
            "LIVE_DISK_HEALTH: elevated={} drives={} hint={:?}",
            report.is_elevated,
            report.drives.len(),
            report.elevated_hint
        );
        for d in &report.drives {
            println!("  DRIVE: {d:?}");
        }
        assert!(!report.checked_at.is_empty());
    }
}
