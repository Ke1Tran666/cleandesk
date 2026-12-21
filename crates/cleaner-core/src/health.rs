use crate::model::{DiskHealthReport, HealthStatus, PhysicalDriveHealth};
use crate::scanner::list_disks;
use chrono::Utc;

#[cfg(target_os = "windows")]
mod win_native {
    use super::*;
    use crate::smart_parse::{
        parse_ata_smart_attributes, parse_nvme_smart_log, ParsedSmartMetrics,
    };
    use std::ffi::c_void;
    use std::mem::{size_of, zeroed};
    use std::ptr::{null, null_mut};

    type Handle = *mut c_void;

    const INVALID_HANDLE_VALUE: Handle = -1isize as Handle;
    const GENERIC_READ: u32 = 0x8000_0000;
    const FILE_SHARE_READ: u32 = 0x0000_0001;
    const FILE_SHARE_WRITE: u32 = 0x0000_0002;
    const OPEN_EXISTING: u32 = 3;

    const IOCTL_STORAGE_QUERY_PROPERTY: u32 = 0x002D_1400;
    const IOCTL_STORAGE_PREDICT_FAILURE: u32 = 0x002D_1100;
    const IOCTL_DISK_GET_LENGTH_INFO: u32 = 0x0007_405C;
    const IOCTL_DISK_GET_DRIVE_GEOMETRY_EX: u32 = 0x0007_00A0;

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

        // Strictly read-only: try GENERIC_READ first (sufficient for NVMe Health Log,
        // Storage Temperature, and IOCTL_STORAGE_PREDICT_FAILURE), then metadata-only (0)
        // which works without Admin privileges. Never request GENERIC_WRITE on raw disks
        // so Windows Security behavior monitoring never flags this as a raw-disk wiper.
        for (access, has_read) in [(GENERIC_READ, true), (0, false)] {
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
            let final_model = model;
            let final_serial = serial_number;

            // Strictly read-only native SMART path:
            // - NVMe internal & compatible bridges: Win32 NVMe Health Log IOCTL (GENERIC_READ)
            // - SATA/ATA/USB: IOCTL_STORAGE_PREDICT_FAILURE below provides both health status
            //   and 512-byte vendor SMART attributes using only GENERIC_READ.
            let mut smart = query_nvme_health_log(handle.0);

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

            let source = if smart.is_some() {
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
            let Some(idx) = line.find(key) else {
                continue;
            };
            let after = &line[idx + key.len()..];
            let Some(eq) = after.find('=') else {
                continue;
            };
            let num_part = after[eq + 1..].trim().trim_end_matches(',').trim();
            if let Ok(v) = num_part.parse::<u64>() {
                return Some(v);
            }
        }
        None
    }

    fn parse_diskutil_bytes(val: &str) -> Option<u64> {
        let start = val.find('(')?;
        let rest = &val[start + 1..];
        let end = rest.find(" Bytes")?;
        rest[..end].trim().parse::<u64>().ok()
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
                            if let Some(bytes) = parse_diskutil_bytes(val) {
                                size_bytes = bytes;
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
            interface_id: i32::from(b'S'),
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
        if let Some(m) = linux_sg_io_in(fd, &asm_cdb, &mut buf)
            .then(|| parse_nvme_smart_log(&buf))
            .flatten()
        {
            return Some((m, "Native Linux USB-NVMe (ASMedia)"));
        }

        // 2. Realtek USB-NVMe (0xE4)
        let rtk_cdb = [
            0xE4, 0x00, 0x02, 0x02, 0x02, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
            0x00, 0x00,
        ];
        buf.fill(0);
        if let Some(m) = linux_sg_io_in(fd, &rtk_cdb, &mut buf)
            .then(|| parse_nvme_smart_log(&buf))
            .flatten()
        {
            return Some((m, "Native Linux USB-NVMe (Realtek)"));
        }

        // 3. SAT ATA PASS-THROUGH(16) (0x85)
        let sat_cdb = [
            0x85, 0x08, 0x0E, 0x00, 0xD0, 0x00, 0x01, 0x00, 0x00, 0x00, 0x4F, 0x00, 0xC2, 0x00,
            0xB0, 0x00,
        ];
        buf.fill(0);
        if let Some(m) = linux_sg_io_in(fd, &sat_cdb, &mut buf)
            .then(|| parse_ata_smart_attributes(&buf))
            .flatten()
        {
            return Some((m, "Native Linux SAT (SG_IO)"));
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
                .ok()
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| format!("/dev/{name}"));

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
            if let Ok(hw_entries) = fs::read_dir(&hwmon_dir) {
                for hw in hw_entries.flatten() {
                    let parsed_c = fs::read_to_string(hw.path().join("temp1_input"))
                        .ok()
                        .and_then(|raw_t| raw_t.trim().parse::<i32>().ok())
                        .map(|milli_c| milli_c / 1000);
                    if parsed_c.is_some() {
                        hwmon_temp = parsed_c;
                        break;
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

    #[cfg(target_os = "windows")]
    let elevated_hint = if missing_deep_sensors && !elevated {
        Some("elevate_windows".to_string())
    } else {
        None
    };

    #[cfg(target_os = "linux")]
    let elevated_hint = if missing_deep_sensors && !elevated {
        Some("elevate_linux".to_string())
    } else {
        None
    };

    #[cfg(target_os = "macos")]
    let elevated_hint: Option<String> = {
        let _ = missing_deep_sensors;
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
